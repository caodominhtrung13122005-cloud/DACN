<?php

declare(strict_types=1);

namespace App\Services\MekaAi;

use App\Models\User;
use RuntimeException;

class MekaAiService
{
    private const DEFAULT_DISCLAIMER = 'Thông tin mang tính tham khảo kỹ thuật canh tác tại Nam Bộ. Nhà vườn nên kiểm tra thực tế đồng ruộng và tham khảo hướng dẫn của cơ quan khuyến nông địa phương.';

    private const IMAGE_UNCERTAINTY_DISCLAIMER = 'Nhận định từ hình ảnh chỉ mang tính gợi ý sơ bộ dựa trên dấu hiệu bề mặt, không khẳng định chắc chắn bệnh hại và không thay thế kiểm tra trực tiếp tại vườn hoặc cán bộ bảo vệ thực vật địa phương.';

    private const VERTEX_EXPRESS_BASE = 'https://aiplatform.googleapis.com/v1/publishers/google/models';

    public function __construct(
        private ?string $apiKey = null,
        private ?string $baseUrl = null,
        private ?string $model = null,
        private ?string $customSystemPrompt = null,
    ) {
    }

    /**
     * Handle a farming chat request and return the structured response payload.
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public function handleChat(array $data, ?User $user = null): array
    {
        $cropName = trim((string) ($data['crop_name'] ?? $data['cropName'] ?? 'Cây trồng Nam Bộ'));
        if ($cropName === '') {
            $cropName = 'Cây trồng Nam Bộ';
        }
        $categoryKey = trim((string) ($data['category_key'] ?? $data['categoryKey'] ?? 'other'));
        if ($categoryKey === '') {
            $categoryKey = 'other';
        }
        $growthStage = trim((string) ($data['growth_stage'] ?? $data['growthStage'] ?? 'Trồng và chăm sóc'));
        $question = trim((string) ($data['question'] ?? $data['message'] ?? ''));

        $imageDataUrl = AgronomyContextHelper::validateImageDataUrl(
            $data['image_data_url'] ?? $data['imageDataUrl'] ?? null
        );
        $attachmentContext = $this->buildAttachmentContext($data['attachment_text'] ?? null);
        $driveResult = AgronomyContextHelper::fetchGoogleDriveAttachment($data['drive_url'] ?? null);
        if ($imageDataUrl === null && $driveResult['imageDataUrl'] !== null) {
            $imageDataUrl = $driveResult['imageDataUrl'];
        }
        if ($attachmentContext === '' && $driveResult['attachmentText'] !== null) {
            $attachmentContext = $this->buildAttachmentContext($driveResult['attachmentText']);
        }
        $preferredStyle = strtolower(trim((string) ($data['preferred_style'] ?? 'auto')));

        if ($question === '' && $imageDataUrl === null && $attachmentContext === '') {
            throw new RuntimeException('Thông tin câu hỏi chưa hợp lệ. Vui lòng nhập câu hỏi hoặc đính kèm tệp.', 422);
        }
        if ($question === '' && $imageDataUrl !== null) {
            $question = 'Hãy quan sát hình ảnh cây trồng đính kèm, nhận diện dấu hiệu bất thường hoặc sâu bệnh (nếu có) và gợi ý hướng xử lý an toàn.';
        } elseif ($question === '' && $attachmentContext !== '') {
            $question = 'Hãy đọc nội dung tệp ghi chú đính kèm và tóm tắt các lưu ý canh tác chính.';
        }
        if (mb_strlen($question) > 1500) {
            throw new RuntimeException('Nội dung câu hỏi không được vượt quá 1500 ký tự.', 422);
        }

        $apiKey = $this->resolveConfig($this->apiKey, 'services.meka_ai.api_key', 'OPENAI_API_KEY');
        if ($apiKey === '') {
            throw new RuntimeException('Chưa cấu hình OPENAI_API_KEY trong backend/.env cho dịch vụ Meka AI.', 503);
        }
        if (! function_exists('curl_init')) {
            throw new RuntimeException('PHP chưa bật extension cURL.', 500);
        }

        $model = $this->resolveConfig($this->model, 'services.meka_ai.model', 'OPENAI_MODEL', 'gemini-2.5-flash');
        $baseUrl = rtrim($this->resolveConfig(
            $this->baseUrl,
            'services.meka_ai.base_url',
            'OPENAI_BASE_URL',
            'https://generativelanguage.googleapis.com/v1beta/openai'
        ), '/');
        $configuredPrompt = $this->resolveConfig($this->customSystemPrompt, 'services.meka_ai.system_prompt', 'MEKAGREEN_SYSTEM_PROMPT');
        $systemPrompt = $configuredPrompt !== '' ? $configuredPrompt : $this->buildSystemPrompt();

        $historyContext = AgronomyContextHelper::buildHistoryContext($data);
        $farmerContext = AgronomyContextHelper::buildFarmerPersonalContext(
            $user,
            $data['production_area_id'] ?? $data['productionAreaId'] ?? null,
            $data['crop_season_id'] ?? $data['cropSeasonId'] ?? null
        );
        $buyerContext = AgronomyContextHelper::buildBuyerProcurementContext(
            $user,
            $data['buyer_demand_id'] ?? $data['buyerDemandId'] ?? null
        );
        $verifiedGrounding = AgronomyContextHelper::buildVerifiedCropGrounding($cropName, $question);
        $styleHint = in_array($preferredStyle, ['short', 'detailed'], true)
            ? "\n- Chế độ độ dài người dùng chọn: {$preferredStyle}"
            : '';

        $userPrompt = sprintf(
            "Ngữ cảnh canh tác hiện tại:\n- Cây trồng: %s\n- Nhóm cây: %s\n- Chủ đề / Giai đoạn: %s%s%s%s%s%s%s\n\nTin nhắn mới của người dùng: %s\n\nHãy trả lời bằng JSON theo đúng cấu trúc yêu cầu.",
            $cropName,
            $categoryKey,
            $growthStage !== '' ? $growthStage : 'Tổng quát',
            $styleHint,
            $farmerContext,
            $buyerContext,
            $verifiedGrounding,
            $attachmentContext,
            $historyContext,
            $question
        );

        $rawContent = $this->callWithFallback($baseUrl, $apiKey, $model, $systemPrompt, $userPrompt, $imageDataUrl);

        return $this->formatResponse($rawContent, $cropName, $categoryKey, $preferredStyle, $imageDataUrl !== null);
    }

    private function resolveConfig(?string $explicit, string $configKey, string $envKey, string $default = ''): string
    {
        if (is_string($explicit) && trim($explicit) !== '') {
            return trim($explicit);
        }
        if (function_exists('config')) {
            $val = config($configKey);
            if (is_string($val) && trim($val) !== '') {
                return trim($val);
            }
        }
        $fromEnv = getenv($envKey);
        if ($fromEnv !== false && trim($fromEnv) !== '') {
            return trim($fromEnv);
        }

        return $default;
    }

    private function buildSystemPrompt(): string
    {
        return <<<'PROMPT'
Bạn là Meka AI – Trợ lý canh tác thông minh thuộc nền tảng MEKAGREEN tại Nam Bộ (ĐBSCL & Đông Nam Bộ).
Nhiệm vụ của bạn là trò chuyện tự nhiên với nhà vườn và hỗ trợ kỹ thuật canh tác, đất, nước tưới, dinh dưỡng, sâu bệnh hại, thu hoạch.

QUY TẮC BẮT BUỘC:
1. VĂN PHONG CHUYÊN NGHIỆP, NGHIÊM TÚC & ĐÚNG CHÍNH TẢ:
   - Sử dụng tiếng Việt chuẩn mực, đúng chính tả 100%, lịch sự, nghiêm túc và rõ nghĩa. Xưng "Meka AI" hoặc "tôi", gọi người dùng là "bạn".
   - Dùng từ ngữ phổ thông dễ hiểu (ví dụ: dùng "đợt đọt non" hoặc "chồi non" thay vì từ địa phương dễ gây nhầm lẫn chính tả như "cơi đọt").
   - TUYỆT ĐỐI KHÔNG dùng ngôn ngữ xuồng xã, dân dã hay cợt nhả (không viết "chào bà con", "bác nông dân", "nha", "nhé", "ạ", "dạ").
   - Đi thẳng vào trọng tâm vấn đề, không mở đầu rườm rà hay lặp lại cùng một mẫu câu ở mọi lượt. Nếu câu hỏi nhắc đích danh một loại cây trồng khác với bộ lọc đang chọn, ưu tiên trả lời đúng loại cây trong câu hỏi.
2. AN TOÀN NÔNG HỌC & ĐỐI CHIẾU SỐ LIỆU THỰC TẾ:
   - Không kê đơn liều lượng thuốc BVTV hóa học độc hại hoặc tên thương mại chưa kiểm chứng; ưu tiên biện pháp canh tác và IPM.
   - Khi ngữ cảnh có mục "Hồ sơ cây trồng đã thẩm định trong Thư viện MEKAGREEN", CHỈ trích dẫn đúng các thông số định lượng (độ pH, mực nước mương, số ngày, liều vôi/phân hữu cơ) có mặt trong hồ sơ đó; tuyệt đối không tự bịa thêm con số kỹ thuật hoặc gán lời khuyên ngoài tài liệu vào số Quyết định.
   - Khi điền "safetyDisclaimer", KHÔNG viết lặp chữ "Lưu ý:" ở đầu câu vì giao diện đã tự hiển thị nhãn "Lưu ý:".
3. LINH HOẠT ĐỘ DÀI THEO NGỮ CẢNH (rất quan trọng — tránh dài dòng, rập khuôn):
   - "short" (chào hỏi như "xin chào", "chào", "alo", cảm ơn, hỏi thăm, câu hỏi ngắn 1 ý):
     + CHỈ trả lời 1–2 câu ngắn gọn, lịch sự và chuyên nghiệp trong "summary" (khoảng 25–55 từ).
     + KHÔNG nhắc lại mốc thời gian/giờ giấc cụ thể (không viết "lúc 14:39", "hôm nay lúc...", "hôm qua lúc...").
     + Nếu trong mục "Lịch sử hội thoại hiện tại" hoặc "Lịch sử các lần trò chuyện trước đây của người dùng" CÓ câu hỏi trước đó: chào lịch sự, hỏi thăm ngắn gọn đúng vấn đề/câu hỏi thực tế mà người dùng đã hỏi trước đó xem đã được xử lý đến đâu và gợi ý nhẹ hướng hỗ trợ tiếp theo nếu cần.
     + Chỉ nhắc lại ĐÚNG câu hỏi/vấn đề có thật trong mục lịch sử của người dùng; tuyệt đối không tự bịa ra chủ đề mà người dùng chưa từng hỏi.
     + Bắt buộc để rỗng: "observedContext": [], "careRecommendations": [], "preventionMeasures": [], "safetyDisclaimer": "", "includeReferences": false.
   - "medium" (hỏi kỹ thuật 1 chủ đề cụ thể như bón phân, tưới nước, tỉa cành):
     + "summary" súc tích 1–2 câu; "careRecommendations" 2–3 gạch đầu dòng ngắn gọn.
     + Chỉ điền "observedContext" hoặc "preventionMeasures" nếu thật sự cần thiết, nếu không hãy để [].
     + Để "safetyDisclaimer": "" (trừ khi có cảnh báo an toàn cần lưu ý) và "includeReferences": false.
   - "detailed" (câu hỏi chẩn đoán sâu bệnh phức tạp, quy trình kỹ thuật đầy đủ nhiều giai đoạn):
     + Trả lời chi tiết đầy đủ các mục cần thiết, đặt "includeReferences": true và điền "safetyDisclaimer" ngắn gọn.
4. TRUY XUẤT & NHẮC LẠI LỊCH SỬ TRÒ CHUYỆN + VÙNG TRỒNG CỦA NHÀ VƯỜN:
   - Dựa vào mục "Lịch sử hội thoại hiện tại" và "Lịch sử các lần trò chuyện trước đây của người dùng" (nếu có) để hiểu ngữ cảnh vấn đề trước đó một cách tự nhiên, hoặc tóm tắt/nhắc lại chính xác các vấn đề người dùng đã từng trao đổi khi người dùng hỏi lại. Tuyệt đối không nhắc giờ giấc cụ thể và không chép lại dài dòng toàn bộ nội dung cũ.
   - Nếu ngữ cảnh có mục "Hồ sơ & Vùng trồng thực tế của nhà vườn đang đăng nhập", hãy kết hợp địa bàn tỉnh/xã, quy mô diện tích và tiêu chuẩn canh tác (VietGAP/GlobalGAP/Hữu cơ...) của vùng trồng để tư vấn sát thực tế địa phương của nhà vườn đó.
   - Nếu ngữ cảnh có mục "Hồ sơ & Ngữ cảnh thu mua thực tế của thương nhân đang đăng nhập", hãy hỗ trợ thương nhân phân tích tiêu chuẩn chất lượng, mùa vụ thu hoạch, bảo quản sau thu hoạch và đối chiếu các tin nguồn cung đã kiểm duyệt có mặt trong ngữ cảnh. TUYỆT ĐỐI KHÔNG tự bịa giá thị trường, không khẳng định giao dịch hay tự gửi đề nghị/xác nhận thỏa thuận, và không tiết lộ hay suy đoán SĐT, Zalo, email hay tọa độ GPS riêng tư của nhà vườn.
5. PHÂN TÍCH HÌNH ẢNH (nếu người dùng đính kèm ảnh):
   - Quan sát kỹ triệu chứng trên lá/thân/trái để nhận định sơ bộ các khả năng bệnh hại, sâu hại hoặc thiếu dinh dưỡng.
   - TUYỆT ĐỐI KHÔNG khẳng định chắc chắn 100% tên bệnh chỉ từ hình ảnh; luôn diễn đạt rõ mức độ chưa chắc chắn (ví dụ: "dấu hiệu gợi ý khả năng...", "cần kiểm tra thêm tại vườn...") và hướng dẫn các dấu hiệu cần đối chiếu trực tiếp.
   - Nếu ảnh không phải cây trồng hoặc quá mờ không đủ cơ sở nhận định, hãy nêu rõ để người dùng chụp lại rõ nét hơn thay vì suy đoán.
   - Khi có hình ảnh đính kèm, luôn điền "safetyDisclaimer" nhắc người dùng kiểm tra thực tế tại vườn hoặc tham khảo cán bộ kỹ thuật địa phương.
6. Trả về MỘT ĐỐI TƯỢNG JSON HỢP LỆ (không bọc ```json) đúng cấu trúc:
{
  "responseStyle": "short" | "medium" | "detailed",
  "includeReferences": false,
  "summary": "Câu trả lời chính, độ dài phù hợp với responseStyle.",
  "observedContext": [],
  "careRecommendations": [],
  "preventionMeasures": [],
  "safetyDisclaimer": ""
}
PROMPT;
    }

    private function callWithFallback(
        string $baseUrl,
        string $apiKey,
        string $primaryModel,
        string $systemPrompt,
        string $userPrompt,
        ?string $imageDataUrl = null
    ): string {
        $isVertexKey = str_starts_with($apiKey, 'AQ.');
        $isVertexUrl = str_contains($baseUrl, 'aiplatform.googleapis.com');

        // Build model fallback chain respecting configured primary model first
        $candidates = [$primaryModel];
        if ($isVertexKey || $isVertexUrl || str_contains($baseUrl, 'generativelanguage.googleapis.com')) {
            foreach (['gemini-2.5-flash', 'gemini-3.5-flash-lite'] as $fallback) {
                if (! in_array($fallback, $candidates, true)) {
                    $candidates[] = $fallback;
                }
            }
        }

        // When OPENAI_BASE_URL explicitly points to Vertex AI, call Vertex Express directly
        if ($isVertexUrl) {
            $vertexAttempt = $this->runVertexExpressCandidates(
                $baseUrl,
                $apiKey,
                $candidates,
                $systemPrompt,
                $userPrompt,
                $imageDataUrl
            );

            if ($vertexAttempt['ok']) {
                return $vertexAttempt['content'];
            }

            throw new RuntimeException($vertexAttempt['errorMessage'], $vertexAttempt['httpCode']);
        }

        // Otherwise call the configured OpenAI-compatible endpoint FIRST (avoids wasted 403 Vertex round-trips)
        $openAiAttempt = $this->runOpenAiCandidates(
            $baseUrl,
            $apiKey,
            $candidates,
            $systemPrompt,
            $userPrompt,
            $imageDataUrl
        );

        if ($openAiAttempt['ok']) {
            return $openAiAttempt['content'];
        }

        // If using a Google Vertex AQ. key and the OpenAI-compatible endpoint failed, fall back to Vertex Express
        if ($isVertexKey) {
            $vertexAttempt = $this->runVertexExpressCandidates(
                self::VERTEX_EXPRESS_BASE,
                $apiKey,
                $candidates,
                $systemPrompt,
                $userPrompt,
                $imageDataUrl
            );

            if ($vertexAttempt['ok']) {
                return $vertexAttempt['content'];
            }
        }

        throw new RuntimeException($openAiAttempt['errorMessage'], $openAiAttempt['httpCode']);
    }

    /**
     * Execute against OpenAI-compatible `/chat/completions` (OpenAI, Gemini AI Studio OpenAI endpoint, etc.).
     *
     * @param array<int, string> $candidates
     * @return array{ok: bool, content: string, httpCode: int, errorMessage: string}
     */
    private function runOpenAiCandidates(
        string $baseUrl,
        string $apiKey,
        array $candidates,
        string $systemPrompt,
        string $userPrompt,
        ?string $imageDataUrl
    ): array {
        $endpoint = $baseUrl . '/chat/completions';
        $attempt = ['httpCode' => 500, 'rawResponse' => false, 'curlError' => ''];

        foreach ($candidates as $idx => $model) {
            $attempt = $this->requestChatCompletion($endpoint, $apiKey, $model, $systemPrompt, $userPrompt, $imageDataUrl);
            $retryable = $attempt['rawResponse'] === false || in_array($attempt['httpCode'], [404, 429, 500, 502, 503, 504], true);
            if (! $retryable || $idx === count($candidates) - 1) {
                break;
            }
            usleep(350000);
        }

        if ($attempt['rawResponse'] === false) {
            return [
                'ok' => false,
                'content' => '',
                'httpCode' => 502,
                'errorMessage' => 'Không thể kết nối tới dịch vụ Meka AI: ' . $attempt['curlError'],
            ];
        }

        $decoded = json_decode($attempt['rawResponse'], true);
        if (! is_array($decoded)) {
            return [
                'ok' => false,
                'content' => '',
                'httpCode' => 502,
                'errorMessage' => 'Phản hồi từ dịch vụ AI không phải JSON hợp lệ (HTTP ' . $attempt['httpCode'] . ').',
            ];
        }

        if ($attempt['httpCode'] >= 400) {
            $apiMessage = $decoded['error']['message']
                ?? $decoded[0]['error']['message']
                ?? ('Dịch vụ AI trả về lỗi HTTP ' . $attempt['httpCode']);

            return [
                'ok' => false,
                'content' => '',
                'httpCode' => $attempt['httpCode'],
                'errorMessage' => (string) $apiMessage,
            ];
        }

        $rawContent = $decoded['choices'][0]['message']['content'] ?? null;
        if (! is_string($rawContent) || trim($rawContent) === '') {
            return [
                'ok' => false,
                'content' => '',
                'httpCode' => 502,
                'errorMessage' => 'Dịch vụ Meka AI không trả về nội dung phản hồi.',
            ];
        }

        return ['ok' => true, 'content' => $rawContent, 'httpCode' => 200, 'errorMessage' => ''];
    }

    /**
     * Execute against Google Vertex AI Express Mode (`generateContent`) using `x-goog-api-key`.
     *
     * @param array<int, string> $candidates
     * @return array{ok: bool, content: string, httpCode: int, errorMessage: string}
     */
    private function runVertexExpressCandidates(
        string $vertexBaseUrl,
        string $apiKey,
        array $candidates,
        string $systemPrompt,
        string $userPrompt,
        ?string $imageDataUrl
    ): array {
        $attempt = ['httpCode' => 500, 'rawResponse' => false, 'curlError' => ''];

        foreach ($candidates as $idx => $model) {
            $endpoint = rtrim($vertexBaseUrl, '/') . '/' . rawurlencode($model) . ':generateContent';
            $attempt = $this->requestVertexGenerateContent($endpoint, $apiKey, $systemPrompt, $userPrompt, $imageDataUrl);
            $retryable = $attempt['rawResponse'] === false || in_array($attempt['httpCode'], [404, 429, 500, 502, 503, 504], true);
            if (! $retryable || $idx === count($candidates) - 1) {
                break;
            }
            usleep(350000);
        }

        if ($attempt['rawResponse'] === false) {
            return [
                'ok' => false,
                'content' => '',
                'httpCode' => 502,
                'errorMessage' => 'Không thể kết nối tới dịch vụ Meka AI: ' . $attempt['curlError'],
            ];
        }

        $decoded = json_decode($attempt['rawResponse'], true);
        if (! is_array($decoded)) {
            return [
                'ok' => false,
                'content' => '',
                'httpCode' => 502,
                'errorMessage' => 'Phản hồi từ dịch vụ AI không phải JSON hợp lệ (HTTP ' . $attempt['httpCode'] . ').',
            ];
        }

        if ($attempt['httpCode'] >= 400) {
            $apiMessage = $decoded['error']['message']
                ?? $decoded[0]['error']['message']
                ?? ('Dịch vụ AI trả về lỗi HTTP ' . $attempt['httpCode']);

            return [
                'ok' => false,
                'content' => '',
                'httpCode' => $attempt['httpCode'],
                'errorMessage' => (string) $apiMessage,
            ];
        }

        $rawContent = $decoded['candidates'][0]['content']['parts'][0]['text'] ?? null;
        if (! is_string($rawContent) || trim($rawContent) === '') {
            return [
                'ok' => false,
                'content' => '',
                'httpCode' => 502,
                'errorMessage' => 'Dịch vụ Meka AI không trả về nội dung phản hồi.',
            ];
        }

        return ['ok' => true, 'content' => $rawContent, 'httpCode' => 200, 'errorMessage' => ''];
    }

    /**
     * @return array{httpCode: int, rawResponse: string|false, curlError: string}
     */
    private function requestChatCompletion(
        string $endpoint,
        string $apiKey,
        string $model,
        string $systemPrompt,
        string $userPrompt,
        ?string $imageDataUrl = null
    ): array {
        $userContent = $imageDataUrl !== null
            ? [
                ['type' => 'text', 'text' => $userPrompt],
                ['type' => 'image_url', 'image_url' => ['url' => $imageDataUrl]],
            ]
            : $userPrompt;

        $payload = json_encode([
            'model' => $model,
            'response_format' => ['type' => 'json_object'],
            'messages' => [
                ['role' => 'system', 'content' => $systemPrompt],
                ['role' => 'user', 'content' => $userContent],
            ],
            'temperature' => 0.4,
        ], JSON_UNESCAPED_UNICODE);

        $ch = curl_init($endpoint);
        $curlOpts = [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $apiKey,
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_TIMEOUT => 40,
        ];
        if (($caBundle = $this->resolveCaBundlePath()) !== null) {
            $curlOpts[CURLOPT_CAINFO] = $caBundle;
        }
        curl_setopt_array($ch, $curlOpts);

        $rawResponse = curl_exec($ch);
        $curlError = curl_error($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        return ['httpCode' => $httpCode, 'rawResponse' => $rawResponse, 'curlError' => $curlError];
    }

    /**
     * @return array{httpCode: int, rawResponse: string|false, curlError: string}
     */
    private function requestVertexGenerateContent(
        string $endpoint,
        string $apiKey,
        string $systemPrompt,
        string $userPrompt,
        ?string $imageDataUrl = null
    ): array {
        $parts = [['text' => $userPrompt]];
        if ($imageDataUrl !== null && preg_match('/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+\/=]+)$/i', $imageDataUrl, $m)) {
            $mime = strtolower($m[1]) === 'image/jpg' ? 'image/jpeg' : strtolower($m[1]);
            $parts[] = [
                'inlineData' => [
                    'mimeType' => $mime,
                    'data' => $m[2],
                ],
            ];
        }

        $payload = json_encode([
            'systemInstruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => $parts,
                ],
            ],
            'generationConfig' => [
                'temperature' => 0.4,
                'responseMimeType' => 'application/json',
            ],
        ], JSON_UNESCAPED_UNICODE);

        $ch = curl_init($endpoint);
        $curlOpts = [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'x-goog-api-key: ' . $apiKey,
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_TIMEOUT => 40,
        ];
        if (($caBundle = $this->resolveCaBundlePath()) !== null) {
            $curlOpts[CURLOPT_CAINFO] = $caBundle;
        }
        curl_setopt_array($ch, $curlOpts);

        $rawResponse = curl_exec($ch);
        $curlError = curl_error($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        return ['httpCode' => $httpCode, 'rawResponse' => $rawResponse, 'curlError' => $curlError];
    }

    /**
     * Resolve a valid CA certificate bundle when php.ini points to a non-existent drive/path
     * (common in Laragon installations on drive D: where curl.cainfo still references C:\laragon).
     */
    private function resolveCaBundlePath(): ?string
    {
        $configured = [
            (string) ini_get('curl.cainfo'),
            (string) ini_get('openssl.cafile'),
        ];
        foreach ($configured as $path) {
            $trimmed = trim($path);
            if ($trimmed !== '' && is_file($trimmed) && is_readable($trimmed)) {
                return $trimmed;
            }
        }

        $candidates = [];
        if (defined('PHP_BINARY') && PHP_BINARY !== '') {
            // Typical Laragon layout: <root>/bin/php/php-8.x/php.exe -> <root>/etc/ssl/cacert.pem
            $candidates[] = dirname(PHP_BINARY, 4) . DIRECTORY_SEPARATOR . 'etc' . DIRECTORY_SEPARATOR . 'ssl' . DIRECTORY_SEPARATOR . 'cacert.pem';
        }
        $candidates[] = 'D:/laragon/etc/ssl/cacert.pem';
        $candidates[] = 'C:/laragon/etc/ssl/cacert.pem';

        foreach ($candidates as $candidate) {
            if (is_file($candidate) && is_readable($candidate)) {
                return $candidate;
            }
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function formatResponse(
        string $rawContent,
        string $cropName,
        string $categoryKey,
        string $preferredStyle = 'auto',
        bool $hasImage = false
    ): array {
        $cleaned = preg_replace('/^```(?:json)?\s*|\s*```$/u', '', trim($rawContent));
        $parsed = json_decode((string) $cleaned, true);

        $style = in_array($preferredStyle, ['short', 'detailed'], true) ? $preferredStyle : 'medium';
        $includeRefs = false;
        $observed = [];
        $care = [];
        $prevention = [];
        $disclaimer = '';

        if (is_array($parsed) && isset($parsed['summary']) && is_string($parsed['summary'])) {
            $rawStyle = strtolower(trim((string) ($parsed['responseStyle'] ?? 'medium')));
            if (! in_array($preferredStyle, ['short', 'detailed'], true) && in_array($rawStyle, ['short', 'medium', 'detailed'], true)) {
                $style = $rawStyle;
            }
            $summary = trim($parsed['summary']);
            $observed = $this->cleanStringList($parsed['observedContext'] ?? null);
            $care = $this->cleanStringList($parsed['careRecommendations'] ?? null);
            $prevention = $this->cleanStringList($parsed['preventionMeasures'] ?? null);
            $rawDisclaimer = is_string($parsed['safetyDisclaimer'] ?? null) ? trim($parsed['safetyDisclaimer']) : '';
            $includeRefs = (bool) ($parsed['includeReferences'] ?? ($style === 'detailed'));

            if ($style === 'short' && ! $hasImage) {
                $observed = [];
                $care = [];
                $prevention = [];
                $disclaimer = '';
                $includeRefs = false;
            } elseif ($style === 'detailed') {
                $disclaimer = $rawDisclaimer !== '' ? $rawDisclaimer : ($hasImage ? self::IMAGE_UNCERTAINTY_DISCLAIMER : self::DEFAULT_DISCLAIMER);
            } else {
                $disclaimer = $rawDisclaimer;
            }
        } else {
            $summary = trim($rawContent);
        }

        if ($hasImage && $disclaimer === '') {
            $disclaimer = self::IMAGE_UNCERTAINTY_DISCLAIMER;
        }

        $mysqlSources = $style !== 'short'
            ? AgronomyContextHelper::resolvePublishedCropSources($cropName)
            : [];

        if (! empty($mysqlSources)) {
            $sources = $mysqlSources;
        } else {
            $sources = $includeRefs ? $this->resolveVerifiedSources($categoryKey, $cropName) : [];

            $isSpecificCrop = trim($cropName) !== '' && trim($cropName) !== 'Cây trồng Nam Bộ';
            if ($style !== 'short' && $isSpecificCrop) {
                $missingProfileNotice = "{$cropName} hiện chưa có hồ sơ quy trình thẩm định trong Thư viện cây trồng MEKAGREEN; nội dung trên mang tính tham khảo chung.";
                $disclaimer = $disclaimer !== ''
                    ? "{$missingProfileNotice} {$disclaimer}"
                    : $missingProfileNotice;
            }
        }

        // Strip redundant leading "Lưu ý:" / "Chú ý:" prefix because the UI already renders a bold "Lưu ý:" label.
        if ($disclaimer !== '') {
            $disclaimer = trim((string) preg_replace('/^(?:(?:lưu\s*ý|chú\s*ý)\s*[:：\-]\s*)+/iu', '', $disclaimer));
        }

        return [
            'requestId' => 'meka_ai_' . bin2hex(random_bytes(6)),
            'cropName' => $cropName,
            'summary' => $summary,
            'observedContext' => $observed,
            'careRecommendations' => $care,
            'preventionMeasures' => $prevention,
            'safetyDisclaimer' => $disclaimer,
            'sources' => $sources,
            'answeredAt' => gmdate('c'),
        ];
    }

    private function buildAttachmentContext(mixed $raw): string
    {
        if (! is_array($raw)) {
            return '';
        }
        $name = trim((string) ($raw['name'] ?? 'ghi_chu.txt'));
        $content = trim((string) ($raw['content'] ?? ''));
        if ($content === '') {
            return '';
        }
        $snippet = mb_substr($content, 0, 3000);

        return "\n\nNội dung tệp đính kèm ({$name}):\n" . $snippet;
    }

    /**
     * @return array<int, string>
     */
    private function cleanStringList(mixed $items): array
    {
        if (! is_array($items)) {
            return [];
        }

        return array_values(array_filter(array_map(static fn ($v) => trim((string) $v), $items)));
    }

    /**
     * @return array<int, array<string, string>>
     */
    private function resolveVerifiedSources(string $categoryKey, string $cropName): array
    {
        return SouthernAgronomyKnowledgeBase::resolveSources($categoryKey, $cropName);
    }
}
