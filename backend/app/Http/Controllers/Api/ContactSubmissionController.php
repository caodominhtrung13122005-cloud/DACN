<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreContactSubmissionRequest;
use App\Http\Requests\UpdateContactSubmissionRequest;
use App\Models\ContactSubmission;
use App\Models\PortalNotification;
use App\Services\PortalNotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ContactSubmissionController extends Controller
{
    public function store(
        StoreContactSubmissionRequest $request,
        PortalNotificationService $notifications
    ): JsonResponse {
        $validated = $request->validated();
        $authenticatedUser = $request->user('sanctum');

        $submission = ContactSubmission::create([
            'reference_code' => ContactSubmission::generateReferenceCode(),
            'full_name' => $validated['full_name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'],
            'message' => $validated['message'],
            'status' => ContactSubmission::STATUS_NEW,
            'submitted_by_user_id' => $authenticatedUser?->id,
            'ip_address' => $request->ip(),
        ]);

        $notifications->createForActiveAdmins(
            type: 'CONTACT_SUBMISSION_NEW',
            title: sprintf('Liên hệ mới %s từ %s', $submission->reference_code, $submission->full_name),
            body: sprintf(
                '%s (%s • %s) vừa gửi thông tin qua biểu mẫu trang Về chúng tôi.',
                $submission->full_name,
                $submission->phone,
                $submission->email
            ),
            actionUrl: '/admin/contacts',
            severity: PortalNotification::SEVERITY_ACTION,
            entityType: 'CONTACT_SUBMISSION',
            entityId: $submission->id,
            dedupKey: 'contact_submission:' . $submission->id,
            meta: [
                'reference_code' => $submission->reference_code,
                'full_name' => $submission->full_name,
            ]
        );

        return response()->json([
            'message' => 'Đã tiếp nhận thông tin của bạn. Cảm ơn bạn đã liên hệ với MEKAGREEN.',
            'data' => [
                'id' => $submission->id,
                'reference_code' => $submission->reference_code,
                'full_name' => $submission->full_name,
                'status' => $submission->status,
                'created_at' => $submission->created_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', 'max:30'],
            'search' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $status = strtoupper(trim((string) ($validated['status'] ?? 'ALL')));
        $search = trim((string) ($validated['search'] ?? ''));
        $perPage = (int) ($validated['per_page'] ?? 20);

        $query = ContactSubmission::query()
            ->with('handler:id,full_name,email')
            ->orderByRaw("CASE WHEN status = 'NEW' THEN 0 WHEN status = 'IN_PROGRESS' THEN 1 ELSE 2 END")
            ->orderByDesc('created_at');

        if (in_array($status, ContactSubmission::STATUSES, true)) {
            $query->where('status', $status);
        }

        if ($search !== '') {
            $like = '%' . addcslashes($search, '%_\\') . '%';
            $query->where(function ($sub) use ($like) {
                $sub->where('reference_code', 'like', $like)
                    ->orWhere('full_name', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('message', 'like', $like)
                    ->orWhere('admin_note', 'like', $like);
            });
        }

        $paginator = $query->paginate($perPage);

        $counts = ContactSubmission::query()
            ->selectRaw("
                COUNT(*) as total,
                SUM(CASE WHEN status = 'NEW' THEN 1 ELSE 0 END) as new_count,
                SUM(CASE WHEN status = 'IN_PROGRESS' THEN 1 ELSE 0 END) as in_progress_count,
                SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) as resolved_count
            ")
            ->first();

        return response()->json([
            'data' => collect($paginator->items())->map(fn (ContactSubmission $item) => $this->serializeAdminItem($item))->values(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
            'summary' => [
                'total' => (int) ($counts->total ?? 0),
                'new_count' => (int) ($counts->new_count ?? 0),
                'in_progress_count' => (int) ($counts->in_progress_count ?? 0),
                'resolved_count' => (int) ($counts->resolved_count ?? 0),
            ],
        ]);
    }

    public function update(UpdateContactSubmissionRequest $request, int $id): JsonResponse
    {
        $submission = ContactSubmission::query()->findOrFail($id);
        $validated = $request->validated();

        $submission->status = $validated['status'];
        if (array_key_exists('admin_note', $validated)) {
            $submission->admin_note = $validated['admin_note'];
        }
        $submission->handled_by = $request->user()->id;
        $submission->handled_at = now();
        $submission->save();

        $submission->load('handler:id,full_name,email');

        return response()->json([
            'message' => 'Đã cập nhật trạng thái liên hệ.',
            'data' => $this->serializeAdminItem($submission),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeAdminItem(ContactSubmission $item): array
    {
        return [
            'id' => $item->id,
            'reference_code' => $item->reference_code,
            'full_name' => $item->full_name,
            'email' => $item->email,
            'phone' => $item->phone,
            'message' => $item->message,
            'status' => $item->status,
            'admin_note' => $item->admin_note,
            'handled_by' => $item->handled_by,
            'handler' => $item->handler ? [
                'id' => $item->handler->id,
                'full_name' => $item->handler->full_name,
                'email' => $item->handler->email,
            ] : null,
            'handled_at' => $item->handled_at?->toIso8601String(),
            'created_at' => $item->created_at?->toIso8601String(),
            'updated_at' => $item->updated_at?->toIso8601String(),
        ];
    }
}
