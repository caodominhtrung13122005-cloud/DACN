<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Services\MekaAi\AgronomyContextHelper;
use App\Services\MekaAi\MekaAiService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class MekaAiImageValidationTest extends TestCase
{
    use DatabaseTransactions;
    private function makeRealImageBytes(string $format, int $width = 16, int $height = 16): string
    {
        $img = imagecreatetruecolor($width, $height);
        $green = imagecolorallocate($img, 22, 101, 52);
        imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $green);

        ob_start();
        match ($format) {
            'jpeg' => imagejpeg($img, null, 85),
            'png' => imagepng($img),
            'webp' => imagewebp($img, null, 85),
            'gif' => imagegif($img),
        };
        $bytes = (string) ob_get_clean();
        imagedestroy($img);

        return $bytes;
    }

    /**
     * Build a tiny forged PNG with arbitrary IHDR width/height to test pre-decode pixel-bomb guard
     * without allocating large memory in PHP.
     */
    private function makeForgedPngHeaderBytes(int $width, int $height): string
    {
        $signature = "\x89PNG\r\n\x1a\n";
        $ihdrData = pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0);
        $ihdrChunk = pack('N', strlen($ihdrData)) . 'IHDR' . $ihdrData . pack('N', crc32('IHDR' . $ihdrData));
        $iendChunk = pack('N', 0) . 'IEND' . pack('N', crc32('IEND'));

        return $signature . $ihdrChunk . $iendChunk;
    }

    public function test_accepts_valid_jpeg_png_webp_and_jpg_alias(): void
    {
        $jpeg = 'data:image/jpeg;base64,' . base64_encode($this->makeRealImageBytes('jpeg'));
        $jpgAlias = 'data:image/jpg;base64,' . base64_encode($this->makeRealImageBytes('jpeg'));
        $png = 'data:image/png;base64,' . base64_encode($this->makeRealImageBytes('png'));
        $webp = 'data:image/webp;base64,' . base64_encode($this->makeRealImageBytes('webp'));

        $this->assertSame($jpeg, AgronomyContextHelper::validateImageDataUrl($jpeg));
        $this->assertSame($jpgAlias, AgronomyContextHelper::validateImageDataUrl($jpgAlias));
        $this->assertSame($png, AgronomyContextHelper::validateImageDataUrl($png));
        $this->assertSame($webp, AgronomyContextHelper::validateImageDataUrl($webp));
        $this->assertNull(AgronomyContextHelper::validateImageDataUrl(null));
        $this->assertNull(AgronomyContextHelper::validateImageDataUrl('   '));
    }

    public function test_rejects_unsupported_mime_types(): void
    {
        $cases = [
            'data:image/gif;base64,' . base64_encode($this->makeRealImageBytes('gif')),
            'data:image/heic;base64,' . base64_encode('fakeheic'),
            'data:image/svg+xml;base64,' . base64_encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
        ];

        foreach ($cases as $payload) {
            try {
                AgronomyContextHelper::validateImageDataUrl($payload);
                $this->fail('Expected 422 RuntimeException for unsupported MIME.');
            } catch (RuntimeException $e) {
                $this->assertSame(422, $e->getCode());
            }
        }
    }

    public function test_rejects_malformed_or_empty_base64(): void
    {
        $cases = [
            'data:image/png;base64,%%%INVALID%%%',
            'data:image/png;base64,ABC', // invalid base64 length for strict mode
            'data:image/jpeg;base64,====',
        ];

        foreach ($cases as $payload) {
            try {
                AgronomyContextHelper::validateImageDataUrl($payload);
                $this->fail('Expected 422 RuntimeException for malformed base64.');
            } catch (RuntimeException $e) {
                $this->assertSame(422, $e->getCode());
            }
        }
    }

    public function test_rejects_mime_spoofing_and_plain_text_disguised_as_image(): void
    {
        $realPng = $this->makeRealImageBytes('png');
        $realJpeg = $this->makeRealImageBytes('jpeg');
        $realGif = $this->makeRealImageBytes('gif');

        $cases = [
            // Plain text disguised as JPEG
            'data:image/jpeg;base64,' . base64_encode('Day la tep van ban gia lam anh JPEG'),
            // Real GIF bytes disguised as JPEG
            'data:image/jpeg;base64,' . base64_encode($realGif),
            // Real PNG bytes disguised with declared JPEG MIME
            'data:image/jpeg;base64,' . base64_encode($realPng),
            // Real JPEG bytes disguised with declared PNG MIME
            'data:image/png;base64,' . base64_encode($realJpeg),
        ];

        foreach ($cases as $payload) {
            try {
                AgronomyContextHelper::validateImageDataUrl($payload);
                $this->fail('Expected 422 RuntimeException for MIME spoof / mismatch.');
            } catch (RuntimeException $e) {
                $this->assertSame(422, $e->getCode());
            }
        }
    }

    public function test_rejects_corrupt_truncated_image_payload(): void
    {
        $validPng = $this->makeRealImageBytes('png', 64, 64);
        // Keep PNG signature + IHDR intact, corrupt & truncate IDAT stream
        $truncatedPng = substr($validPng, 0, 42) . "\x00\x00\x00\x10IDAT\xff\xfe\xfd\xfc";
        $payload = 'data:image/png;base64,' . base64_encode($truncatedPng);

        try {
            AgronomyContextHelper::validateImageDataUrl($payload);
            $this->fail('Expected 422 RuntimeException for corrupted/truncated PNG.');
        } catch (RuntimeException $e) {
            $this->assertSame(422, $e->getCode());
        }
    }

    public function test_rejects_oversized_payload_and_respects_4mb_boundary(): void
    {
        // Strictly over 4 MB (4 MB + 1 byte)
        $over4Mb = 'data:image/jpeg;base64,' . base64_encode(str_repeat("\xFF", 4 * 1024 * 1024 + 1));
        try {
            AgronomyContextHelper::validateImageDataUrl($over4Mb);
            $this->fail('Expected 422 RuntimeException for >4MB payload.');
        } catch (RuntimeException $e) {
            $this->assertSame(422, $e->getCode());
            $this->assertStringContainsString('4 MB', $e->getMessage());
        }

        // Valid PNG padded with valid PNG tEXt/trailing comment-free boundary? Instead check a real JPEG with EXIF/comment bytes right at 4 MB limit
        // A valid JPEG allows arbitrary trailing bytes after EOI only? Better: test an exact 4,194,304-byte valid PNG with a valid ancillary tEXt chunk!
        $basePng = $this->makeRealImageBytes('png', 8, 8);
        $iendPos = strrpos($basePng, 'IEND') - 4;
        $prefix = substr($basePng, 0, $iendPos);
        $iend = substr($basePng, $iendPos);
        $targetBytes = 4 * 1024 * 1024;
        // tEXt chunk overhead = 4 (len) + 4 (type) + 4 (crc) + 5 ("k\0" key) = 12 + dataLen
        $dataLen = $targetBytes - strlen($prefix) - strlen($iend) - 12;
        $textData = "k\x00" . str_repeat('a', $dataLen - 2);
        $textChunk = pack('N', strlen($textData)) . 'tEXt' . $textData . pack('N', crc32('tEXt' . $textData));
        $exact4MbPng = $prefix . $textChunk . $iend;
        $this->assertSame($targetBytes, strlen($exact4MbPng));

        $exactDataUrl = 'data:image/png;base64,' . base64_encode($exact4MbPng);
        $this->assertSame($exactDataUrl, AgronomyContextHelper::validateImageDataUrl($exactDataUrl));
    }

    public function test_rejects_pixel_bomb_dimensions_before_full_decode(): void
    {
        // Case 1: Single dimension exceeds 8192 px (9000 x 10)
        $tooWide = 'data:image/png;base64,' . base64_encode($this->makeForgedPngHeaderBytes(9000, 10));
        try {
            AgronomyContextHelper::validateImageDataUrl($tooWide);
            $this->fail('Expected 422 RuntimeException for width > 8192px.');
        } catch (RuntimeException $e) {
            $this->assertSame(422, $e->getCode());
            $this->assertStringContainsString('8192px', $e->getMessage());
        }

        // Case 2: Total pixels exceed 25 MP (6000 x 5000 = 30,000,000 px) while each side <= 8192
        $tooManyPixels = 'data:image/png;base64,' . base64_encode($this->makeForgedPngHeaderBytes(6000, 5000));
        try {
            AgronomyContextHelper::validateImageDataUrl($tooManyPixels);
            $this->fail('Expected 422 RuntimeException for total pixels > 25 MP.');
        } catch (RuntimeException $e) {
            $this->assertSame(422, $e->getCode());
            $this->assertStringContainsString('25 triệu', $e->getMessage());
        }
    }

    public function test_endpoint_returns_http_422_and_never_calls_gemini_for_spoofed_or_corrupt_image(): void
    {
        $geminiCalled = 0;
        $stubService = new class($geminiCalled) extends MekaAiService {
            public function __construct(private int &$called)
            {
                parent::__construct('fake-test-key', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash');
            }

            protected function requestNativeGenerateContent(string $endpoint, string $apiKey, array $payload, int $timeoutSeconds = 22): array
            {
                $this->called++;
                return ['httpCode' => 200, 'rawResponse' => '{}', 'curlError' => ''];
            }
        };
        $this->app->instance(MekaAiService::class, $stubService);

        $farmer = User::create([
            'full_name' => 'Nông dân Test Image',
            'email' => 'farmer.img.' . uniqid() . '@mekagreen.local',
            'phone' => '0982' . random_int(100000, 999999),
            'password' => Hash::make('Secret@12345'),
            'role' => 'FARMER',
            'account_type' => 'INDIVIDUAL',
            'status' => 'ACTIVE',
        ]);

        $spoofedPayload = 'data:image/jpeg;base64,' . base64_encode('plain text pretending to be jpeg');
        $resSpoof = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Xem giúp lá này',
            'image_data_url' => $spoofedPayload,
        ]);
        $resSpoof->assertStatus(422)->assertJsonPath('success', false);
        $this->assertSame(0, $geminiCalled);

        $pixelBomb = 'data:image/png;base64,' . base64_encode($this->makeForgedPngHeaderBytes(7000, 7000));
        $resBomb = $this->actingAs($farmer, 'sanctum')->postJson('/api/farming/ai-assistant', [
            'crop_name' => 'Xoài',
            'question' => 'Xem giúp lá này',
            'image_data_url' => $pixelBomb,
        ]);
        $resBomb->assertStatus(422)->assertJsonPath('success', false);
        $this->assertSame(0, $geminiCalled);
    }
}
