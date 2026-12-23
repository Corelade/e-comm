import re
from django.core.validators import validate_email
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
import random, string
from django.conf import settings
import secrets


def is_valid_text(**kwargs):
    """
    Check if a string is valid text when necessary

    Normal Text
    - contains just alphanumeric characters

    Returns (is_valid, message, field): field names the input that failed, or None
    """
    normal_regex = r"^[a-zA-Z\S]+$"
    password_regex = (
        r"^(?=.*[A-Z])"
        r"(?=.*[a-z])"
        r"(?=.*\d)"
        r"\S{8,}$"  # 8+ characters, no spaces; symbols allowed but not required
    )
    for key, text in kwargs.items():
        text = text.strip()
        if (key == "password") or (key == "confirm_password"):
            if not re.search(password_regex, text):
                return False, "Password requirements not met", key

        if key == "email":
            try:
                validate_email(text)
            except ValidationError:
                return False, "Invalid Email Address", key

        else:
            if not re.search(normal_regex, text):
                return False, f"{key} is Not Valid", key

    return True, "", None


def generate_order_id(n: int = 12):
    code = "".join(random.choices(string.ascii_uppercase + string.digits, k=n))
    return code

def merge_payload(arr: list) -> list:
    """
    Function to merge duplicate keys in dicts in arrs and combine their quantity
    [
        {
            "id": 3,
            "quantity": 1
        },
        {
            "id": 3,
            "quantity": 1
        }
    ] => {"id":3, "quantity":2}
    """

    merged = {}
    for item in arr:
        pid = item["id"]
        merged[pid] = merged.get(pid, 0) + item["quantity"]
    return [{"id": pid, "quantity": qty} for pid, qty in merged.items()]
