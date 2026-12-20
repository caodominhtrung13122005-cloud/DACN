<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mã xác nhận đặt lại mật khẩu — MEKAGREEN</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F2F8F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#102A21;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background-color:#FFFFFF;border-radius:16px;border:1px solid #DCEAE1;overflow:hidden;">
    <tr>
      <td style="background-color:#063D2C;padding:22px 28px;text-align:center;">
        <div style="font-size:20px;font-weight:800;letter-spacing:0.5px;color:#FFFFFF;">MEKAGREEN</div>
        <div style="font-size:12px;color:#CFE7D7;margin-top:4px;">Quản lý canh tác &amp; kết nối nông sản Nam Bộ</div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">
          Xin chào <strong>{{ $recipientName }}</strong>,
        </p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
          Hệ thống MEKAGREEN vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Vui lòng nhập mã xác nhận 6 số bên dưới vào trang khôi phục mật khẩu:
        </p>
        <div style="margin:0 0 20px;padding:18px 20px;background-color:#EAF7EF;border:1px solid #B7DFC4;border-radius:12px;text-align:center;">
          <div style="font-size:12px;font-weight:600;color:#166534;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;">
            Mã xác nhận OTP
          </div>
          <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#063D2C;font-family:'Courier New',Courier,monospace;">
            {{ $otpCode }}
          </div>
        </div>
        <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#475569;">
          • Mã xác nhận có hiệu lực trong <strong>{{ $expiresInMinutes }} phút</strong> và chỉ sử dụng được một lần.<br />
          • Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
        </p>
        <p style="margin:16px 0 0;font-size:12.5px;line-height:1.6;color:#64748B;border-top:1px solid #E2E8F0;padding-top:14px;">
          Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email — mật khẩu tài khoản MEKAGREEN của bạn vẫn giữ nguyên an toàn.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
