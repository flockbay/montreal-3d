import datetime
import unittest

from neighbourhood.bus_times import distances, service_days, seconds


class ServiceDays(unittest.TestCase):
    def test_a_night_trip_can_run_into_the_following_morning(self):
        self.assertEqual(seconds("29:10:24"), 86400 + 5 * 3600 + 10 * 60 + 24)

    def test_the_departure_platform_of_a_loop_can_be_closer_to_the_return_lane(self):
        corners = [0, 0, 0, 100, 10, 0, 0, -100]
        self.assertEqual(distances(corners, [(9, 0), (0, 54), (10, 25), (10, 0)]), [0, 54, 185, 210])

    def test_exceptions_add_and_cancel_service_across_new_year(self):
        regular = dict.fromkeys("monday tuesday wednesday thursday friday saturday sunday".split(), "1")
        calendar = [dict(regular, service_id="daily", start_date="20261231", end_date="20270102")]
        changes = [
            dict(service_id="daily", date="20270101", exception_type="2"),
            dict(service_id="holiday", date="20270101", exception_type="1"),
        ]
        first, days = service_days(calendar, changes, {"daily": 0, "holiday": 1})
        self.assertEqual(first, (datetime.date(2026, 12, 31) - datetime.date(1970, 1, 1)).days)
        self.assertEqual(days, [[0], [1], [0]])
