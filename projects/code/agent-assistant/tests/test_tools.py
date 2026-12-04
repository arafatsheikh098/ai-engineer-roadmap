import pytest

from agent.tools import (TOOL_SPECS, BusDesk, ToolError, calculate_budget, convert_currency,
                         get_weather, make_registry, run_tool)


def test_convert_currency_uses_the_example_rates():
    assert convert_currency(18000, "BDT", "USD")["result"] == 150.0      # 18000 / 120
    assert convert_currency(10, "usd", "bdt")["result"] == 1200.0
    with pytest.raises(ToolError):
        convert_currency(5, "BDT", "XYZ")


def test_budget_total_and_split():
    out = calculate_budget([{"label": "bus", "amount_bdt": 1950}, {"label": "hotel", "amount_bdt": 6000}], 3)
    assert out["total_bdt"] == 7950 and out["per_person_bdt"] == 2650


def test_weather_is_case_insensitive_and_rejects_unknown_cities():
    assert get_weather("sylhet")["city"] == "Sylhet"
    with pytest.raises(ToolError):
        get_weather("Atlantis")


def test_find_and_book_changes_seats_left():
    desk = BusDesk()
    buses = desk.find_buses("Dhaka", "Sylhet")["buses"]
    assert buses[0]["depart"] == "06:30"                                    # sorted by time
    booking = desk.book_bus_seat("PX-101", 3, "Rafi")
    assert booking["total_fare_bdt"] == 1950 and booking["booking_ref"].startswith("BK-")
    assert desk.find_buses("Dhaka", "Sylhet")["buses"][0]["seats_left"] == 6
    with pytest.raises(ToolError):
        desk.book_bus_seat("PX-109", 5, "Rafi")                             # only 2 seats left


def test_every_spec_has_a_function_and_a_strict_schema():
    registry = make_registry()
    for spec in TOOL_SPECS:
        assert spec["name"] in registry
        schema = spec["input_schema"]
        assert schema["additionalProperties"] is False
        assert set(schema["required"]) == set(schema["properties"])
    with pytest.raises(ToolError):
        run_tool(registry, "get_weather", {"town": "Dhaka"})                # wrong argument name
