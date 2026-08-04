"""
Global Error Handling Module
"""

import logging
import traceback
from flask import jsonify

logger = logging.getLogger(__name__)

class AppCustomError(Exception):
    """Base Custom Exception with detailed diagnostics."""
    def __init__(self, message, error_name="ApplicationError", cause=None, suggested_fix=None, status_code=500):
        super().__init__(message)
        self.message = message
        self.error_name = error_name
        self.cause = cause or "An unexpected runtime condition occurred."
        self.suggested_fix = suggested_fix or "Check application logs for details."
        self.status_code = status_code

def format_error_response(err, status_code=500):
    """Formats a structured JSON error response."""
    tb = traceback.format_exc()
    error_name = getattr(err, 'error_name', err.__class__.__name__)
    cause = getattr(err, 'cause', str(err))
    suggested_fix = getattr(err, 'suggested_fix', "Verify dataset format, file permissions, or network connectivity.")
    message = str(err) if str(err) else "An unhandled exception occurred."

    logger.error(f"[{error_name}] {message}\nTraceback:\n{tb}")

    return jsonify({
        "status": "error",
        "error_name": error_name,
        "message": message,
        "cause": cause,
        "suggested_fix": suggested_fix,
        "traceback": tb.splitlines(),
        "retry_allowed": True
    }), status_code

def register_error_handlers(app):
    """Registers Flask global error handlers."""

    @app.errorhandler(AppCustomError)
    def handle_custom_error(e):
        return format_error_response(e, status_code=e.status_code)

    @app.errorhandler(404)
    def handle_404(e):
        return jsonify({
            "status": "error",
            "error_name": "NotFoundError",
            "message": "The requested resource or endpoint was not found.",
            "cause": "Endpoint URL is invalid or unavailable.",
            "suggested_fix": "Verify the URL endpoint requested.",
            "traceback": [],
            "retry_allowed": False
        }), 404

    @app.errorhandler(500)
    def handle_500(e):
        return format_error_response(e, status_code=500)

    @app.errorhandler(Exception)
    def handle_generic_exception(e):
        return format_error_response(e, status_code=500)
