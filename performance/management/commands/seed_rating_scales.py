from django.core.management.base import BaseCommand
from core.models import Org

class Command(BaseCommand):
    help = 'Seed default rating scales for performance module'

    def handle(self, *args, **options):
        from performance.models import RatingScale, RatingScaleOption

        # Get or create default org (for dev)
        org = Org.objects.first()
        if not org:
            org = Org.objects.create(name="Default Org")

        scales_data = [
            {
                'name': '1-5 Scale',
                'code': '1-5',
                'min_value': 1,
                'max_value': 5,
                'normalized_to': 100,
                'options': [
                    {'value': 1, 'label': 'Poor', 'description': 'Below expectations'},
                    {'value': 2, 'label': 'Fair', 'description': 'Below some expectations'},
                    {'value': 3, 'label': 'Good', 'description': 'Meets expectations'},
                    {'value': 4, 'label': 'Very Good', 'description': 'Exceeds expectations'},
                    {'value': 5, 'label': 'Excellent', 'description': 'Far exceeds expectations'},
                ]
            },
            {
                'name': '1-10 Scale',
                'code': '1-10',
                'min_value': 1,
                'max_value': 10,
                'normalized_to': 100,
                'options': [
                    {'value': i, 'label': f'{i}/10', 'description': f'{i} out of 10'}
                    for i in range(1, 11)
                ]
            },
            {
                'name': 'Exceeds/Meets/Below',
                'code': 'EMB',
                'min_value': 1,
                'max_value': 3,
                'normalized_to': 100,
                'options': [
                    {'value': 1, 'label': 'Below Expectations', 'description': 'Does not meet expectations'},
                    {'value': 2, 'label': 'Meets Expectations', 'description': 'Meets all expectations'},
                    {'value': 3, 'label': 'Exceeds Expectations', 'description': 'Goes beyond expectations'},
                ]
            },
        ]

        for scale_data in scales_data:
            options = scale_data.pop('options')
            scale, created = RatingScale.objects.get_or_create(
                org=org,
                code=scale_data['code'],
                defaults=scale_data
            )

            if created:
                for opt in options:
                    RatingScaleOption.objects.create(
                        org=org,
                        rating_scale=scale,
                        **opt
                    )
                    print(f"Created rating scale: {scale.name}")
            else:
                print(f"Rating scale already exists: {scale.name}")

        print("Rating scales seeded successfully!")
