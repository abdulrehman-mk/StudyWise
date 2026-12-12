"""
Outgoing email for StudyWise: one-time codes for sign-up and password reset.
SMTP settings come from the environment (see .env.example).
"""

import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from html import escape

# Subject, heading and explanation for each kind of code
_CODE_EMAILS = {
    "signup": (
        "Your StudyWise verification code",
        "Confirm your email",
        "Enter this code to finish creating your StudyWise account.",
        "If you did not sign up for StudyWise, you can ignore this email and no account will be created.",
    ),
    "reset": (
        "Your StudyWise password reset code",
        "Reset your password",
        "Enter this code to choose a new password for your StudyWise account.",
        "If you did not ask to reset your password, you can ignore this email. Your password will not change.",
    ),
}


def is_smtp_configured() -> bool:
    """Whether the mandatory SMTP settings are present."""
    return bool((os.getenv("SMTP_HOST") or "").strip() and (os.getenv("SMTP_PORT") or "").strip())


def send_code_email(to_email: str, recipient_name: str, code: str, purpose: str,
                    valid_minutes: int) -> tuple[bool, str]:
    """
    Email a one-time code. ``purpose`` is "signup" or "reset".
    Returns (sent, message); the message never contains credentials.
    """
    subject, heading, intro, ignore_note = _CODE_EMAILS[purpose]
    name = (recipient_name or "").strip() or "there"
    validity = f"The code expires in {valid_minutes} minutes and works once. Never share it with anyone."

    text = f"""Hello {name},

{intro}

{code}

{validity}

{ignore_note}

StudyWise
"""

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:'IBM Plex Sans',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#171717;line-height:1.6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 24px;font-size:15px;font-weight:600;">StudyWise</p>
              <h1 style="margin:0 0 8px;font-size:20px;font-weight:500;">{escape(heading)}</h1>
              <p style="margin:0 0 4px;font-size:15px;color:#525252;">Hello {escape(name)},</p>
              <p style="margin:0 0 24px;font-size:15px;color:#525252;">{escape(intro)}</p>
              <p style="margin:0 0 24px;padding:16px;background:#f4f4f5;border-radius:8px;text-align:center;font-family:'IBM Plex Mono',Menlo,Consolas,monospace;font-size:32px;letter-spacing:8px;color:#2b4fc4;">{code}</p>
              <p style="margin:0 0 16px;font-size:13px;color:#525252;">{escape(validity)}</p>
              <p style="margin:0;font-size:13px;color:#6b6b6b;">{escape(ignore_note)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
"""

    message = MIMEMultipart("alternative")
    message["Subject"] = subject
    message["To"] = to_email
    message.attach(MIMEText(text, "plain", "utf-8"))
    message.attach(MIMEText(html, "html", "utf-8"))
    return _send(message)


def _send(message) -> tuple[bool, str]:
    if not is_smtp_configured():
        return False, "SMTP is not configured."

    host = os.getenv("SMTP_HOST", "").strip()
    port_raw = os.getenv("SMTP_PORT", "587").strip()
    try:
        port = int(port_raw)
    except ValueError:
        return False, f"Invalid SMTP_PORT: '{port_raw}'"
    username = (os.getenv("SMTP_USERNAME") or "").strip()
    password = (os.getenv("SMTP_PASSWORD") or "").strip()
    message["From"] = (os.getenv("SMTP_FROM_EMAIL") or username or "no-reply@studywise.app").strip()

    server = None
    try:
        # Port 465 is implicit TLS; other ports upgrade with STARTTLS when offered
        if port == 465:
            server = smtplib.SMTP_SSL(host, port, timeout=15)
        else:
            server = smtplib.SMTP(host, port, timeout=15)
            server.ehlo()
            if server.has_extn("STARTTLS"):
                server.starttls()
                server.ehlo()
        if username and password:
            server.login(username, password)
        server.send_message(message)
        return True, "Sent."
    except Exception as e:
        # Log only the error type and text: never the credentials
        print(f"SMTP error while sending to {message['To']}: {type(e).__name__} - {e}")
        return False, f"Email delivery failed ({type(e).__name__})."
    finally:
        if server:
            try:
                server.quit()
            except Exception:
                pass
