import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

def is_smtp_configured() -> bool:
    """Check whether mandatory SMTP configuration settings are provided."""
    host = (os.getenv("SMTP_HOST") or "").strip()
    port = (os.getenv("SMTP_PORT") or "").strip()
    return bool(host and port)

def get_frontend_url() -> str:
    """Retrieve the base frontend URL for generating links."""
    return (os.getenv("FRONTEND_URL") or "http://localhost:5173").rstrip("/")

def send_password_reset_email(to_email: str, recipient_name: str, reset_token: str) -> tuple[bool, str]:
    """
    Send a secure password reset email containing the unique token link.
    Returns:
      (success: bool, message: str)
    """
    if not is_smtp_configured():
        return False, "SMTP server is not configured. Email cannot be delivered."

    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_port_raw = os.getenv("SMTP_PORT", "587").strip()
    try:
        smtp_port = int(smtp_port_raw)
    except ValueError:
        return False, f"Invalid SMTP_PORT: '{smtp_port_raw}'"

    smtp_username = (os.getenv("SMTP_USERNAME") or "").strip()
    smtp_password = (os.getenv("SMTP_PASSWORD") or "").strip()
    from_email = (os.getenv("SMTP_FROM_EMAIL") or smtp_username or "no-reply@studywise.app").strip()

    frontend_url = get_frontend_url()
    reset_link = f"{frontend_url}/?token={reset_token}"

    display_name = recipient_name.strip() if recipient_name else "Student"

    # Plain-text version
    text_content = f"""Hello {display_name},

We received a request to reset your StudyWise account password.

To set up a new password, click the link below (or copy and paste it into your browser):
{reset_link}

This link is valid for exactly 15 minutes and can only be used once.

If you did not request this password reset, please ignore this email. Your current password remains safe and secure.

Best regards,
The StudyWise Team
"""

    # Responsive HTML version adhering to StudyWise brand colors (Navy #172554, Teal #0F766E)
    html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your StudyWise Password</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.05);">
          <!-- Header Bar -->
          <tr>
            <td style="background-color: #172554; padding: 24px 32px; text-align: left;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="color: #ffffff; font-size: 20px; font-weight: 800; letter-spacing: -0.02em;">
                    StudyWise
                  </td>
                  <td style="padding-left: 10px; color: #14b8a6; font-size: 13px; font-weight: 600;">
                    • Security
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 32px;">
              <h1 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 700; color: #172554;">
                Password Reset Request
              </h1>
              <p style="margin: 0 0 16px 0; font-size: 15px; color: #334155;">
                Hello <strong>{display_name}</strong>,
              </p>
              <p style="margin: 0 0 24px 0; font-size: 15px; color: #475569;">
                We received a request to reset the password for your StudyWise account. Click the button below to choose a new password:
              </p>

              <!-- CTA Button -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
                <tr>
                  <td align="center" style="border-radius: 6px; background-color: #0f766e;">
                    <a href="{reset_link}" target="_blank" style="display: inline-block; padding: 12px 28px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 6px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Notice Box -->
              <div style="background-color: #f0fdfa; border-left: 4px solid #0f766e; padding: 12px 16px; border-radius: 4px; margin: 24px 0 20px 0;">
                <p style="margin: 0; font-size: 13px; color: #0f766e; font-weight: 600;">
                  ⏱ Link expires in exactly 15 minutes.
                </p>
                <p style="margin: 4px 0 0 0; font-size: 12px; color: #475569;">
                  This single-use link can only be used once. If expired, please request a new link.
                </p>
              </div>

              <p style="margin: 24px 0 8px 0; font-size: 13px; color: #64748b;">
                If the button above does not work, copy and paste this link into your browser:
              </p>
              <p style="margin: 0 0 24px 0; font-size: 12px; word-break: break-all;">
                <a href="{reset_link}" style="color: #0f766e; text-decoration: underline;">{reset_link}</a>
              </p>

              <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;">

              <p style="margin: 0; font-size: 13px; color: #94a3b8;">
                If you did not make this request, you can safely ignore this email. Your password will not change.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 16px 32px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 12px; color: #94a3b8;">
              StudyWise • Your Learning. Better Organized.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""

    msg = MIMEMultipart("alternative")
    msg["Subject"] = "Reset Your StudyWise Password"
    msg["From"] = from_email
    msg["To"] = to_email

    msg.attach(MIMEText(text_content, "plain", "utf-8"))
    msg.attach(MIMEText(html_content, "html", "utf-8"))

    server = None
    try:
        # Use SSL for port 465, or standard SMTP with STARTTLS for other ports
        if smtp_port == 465:
            server = smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15)
        else:
            server = smtplib.SMTP(smtp_host, smtp_port, timeout=15)
            # Send EHLO and initiate STARTTLS if supported
            server.ehlo()
            if server.has_extn("STARTTLS"):
                server.starttls()
                server.ehlo()

        if smtp_username and smtp_password:
            server.login(smtp_username, smtp_password)

        server.send_message(msg)
        return True, "Password reset email sent successfully."
    except Exception as e:
        # Avoid leaking passwords or internal connection strings in exceptions
        error_type = type(e).__name__
        print(f"SMTP error while sending to {to_email}: {error_type} - {e}")
        return False, f"Email delivery failed ({error_type})."
    finally:
        if server:
            try:
                server.quit()
            except Exception:
                pass

