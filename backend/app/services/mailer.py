"""Email delivery for OTPs, selected by EMAIL_PROVIDER: console | smtp | resend | brevo | gmailscript."""
import logging
import smtplib
from email.message import EmailMessage
from email.utils import parseaddr
from html import escape
from typing import Protocol

import httpx

from app.core.config import settings
from app.core.errors import AppError

log = logging.getLogger("mailer")
FAIL = ("email_failed", "Could not send the email right now. Please try again.")


class MailProvider(Protocol):
    def send(self, to: str, subject: str, text: str, html: str) -> None: ...


class ConsoleProvider:
    """Development only. Refused in production by Settings.production_problems()."""

    def send(self, to: str, subject: str, text: str, html: str) -> None:
        log.warning("[DEV EMAIL] to=%s subject=%s\n%s", to, subject, text)


class SmtpProvider:
    def send(self, to: str, subject: str, text: str, html: str) -> None:
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = settings.email_from, to, subject
        msg.set_content(text)
        msg.add_alternative(html, subtype="html")
        try:
            if settings.smtp_ssl:
                server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=15)
            else:
                server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15)
            with server:
                if not settings.smtp_ssl and settings.smtp_starttls:
                    server.starttls()
                if settings.smtp_user:
                    server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
        except (smtplib.SMTPException, OSError) as e:
            log.error("SMTP send failed: %s", e)
            raise AppError(502, *FAIL)


class ResendProvider:
    URL = "https://api.resend.com/emails"

    def send(self, to: str, subject: str, text: str, html: str) -> None:
        try:
            r = httpx.post(self.URL, headers={"Authorization": f"Bearer {settings.resend_api_key}"}, timeout=15,
                           json={"from": settings.email_from, "to": [to], "subject": subject, "text": text, "html": html})
        except httpx.HTTPError as e:
            log.error("Resend request failed: %s", e)
            raise AppError(502, *FAIL)
        if r.status_code >= 400:
            log.error("Resend rejected the email: %s %s", r.status_code, r.text[:200])
            raise AppError(502, *FAIL)


class BrevoProvider:
    """Brevo transactional API over HTTPS (port 443). Use this where outbound SMTP is blocked (e.g. Render free)."""
    URL = "https://api.brevo.com/v3/smtp/email"

    def send(self, to: str, subject: str, text: str, html: str) -> None:
        name, addr = parseaddr(settings.email_from)
        sender = {"email": addr, **({"name": name} if name else {})}
        try:
            r = httpx.post(self.URL, headers={"api-key": settings.brevo_api_key, "accept": "application/json"}, timeout=15,
                           json={"sender": sender, "to": [{"email": to}], "subject": subject, "textContent": text, "htmlContent": html})
        except httpx.HTTPError as e:
            log.error("Brevo request failed: %s", e)
            raise AppError(502, *FAIL)
        if r.status_code >= 400:
            log.error("Brevo rejected the email: %s %s", r.status_code, r.text[:300])
            raise AppError(502, *FAIL)


class GmailScriptProvider:
    """Sends through your own Gmail via a Google Apps Script web app (docs/gmail-apps-script.gs).
    Plain HTTPS, so it works where outbound SMTP is blocked. The Gmail account that owns the script is the sender."""

    def send(self, to: str, subject: str, text: str, html: str) -> None:
        name, _addr = parseaddr(settings.email_from)
        try:
            # Apps Script answers a POST with a 302 to the result, so redirects must be followed.
            r = httpx.post(settings.gmail_script_url, timeout=30, follow_redirects=True,
                           json={"key": settings.gmail_script_key, "to": to, "subject": subject, "text": text, "html": html,
                                 "name": name or "Secret Santa 2026"})
            ok = r.status_code < 400 and r.json().get("ok") is True
        except (httpx.HTTPError, ValueError) as e:
            log.error("Gmail script request failed: %s", e)
            raise AppError(502, *FAIL)
        if not ok:
            log.error("Gmail script rejected the email: %s %s", r.status_code, r.text[:300])
            raise AppError(502, *FAIL)


def get_provider() -> MailProvider:
    name = settings.email_provider
    if name == "smtp":
        return SmtpProvider()
    if name == "resend":
        return ResendProvider()
    if name == "brevo":
        return BrevoProvider()
    if name == "gmailscript":
        return GmailScriptProvider()
    if name == "console":
        if settings.is_production:
            raise AppError(500, "email_misconfigured", "Email provider is not configured.")
        return ConsoleProvider()
    raise AppError(500, "email_misconfigured", "Unknown email provider.")


def send_otp(to: str, otp: str) -> None:
    mins = max(1, settings.otp_ttl_seconds // 60)
    subject = f"{otp} is your Secret Santa 2026 sign-in code"
    text = (f"Your Secret Santa 2026 code is {otp}.\n\nIt expires in {mins} minutes and works once. "
            "If you didn't ask for it, you can ignore this email.\n\n— Rotaract Club of Pune City Fortune")
    html = (f'<div style="font-family:Georgia,serif;max-width:420px;margin:auto;padding:24px;background:#FAF6EF;color:#292525">'
            f'<h2 style="color:#641E2B;margin:0 0 4px">Secret Santa 2026 🎄</h2>'
            f'<p style="color:#857C75;margin:0 0 20px">A Little Mystery, A Lot of Magic.</p>'
            f'<p>Your sign-in code:</p><p style="font-size:34px;letter-spacing:8px;font-weight:bold;color:#641E2B;margin:8px 0">{escape(otp)}</p>'
            f'<p style="color:#857C75;font-size:13px">Expires in {mins} minutes · single use. If you didn’t ask for this, ignore this email.</p>'
            f'<p style="color:#857C75;font-size:12px;margin-top:24px">Rotaract Club of Pune City Fortune</p></div>')
    get_provider().send(to, subject, text, html)
