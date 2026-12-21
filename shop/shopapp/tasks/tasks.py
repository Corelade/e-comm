from celery import shared_task
from django.core.mail import send_mail
import time

@shared_task
def send_email(**kwargs):
    try:
        send_mail(
        subject=kwargs['subject'],
        message=kwargs['message'],
        recipient_list=kwargs['recipient'],
        from_email=None,
        html_message=kwargs['html_message'],
        fail_silently=False
    )
    except Exception as e:
        print(type(e).__name__)
        print(str(e))
