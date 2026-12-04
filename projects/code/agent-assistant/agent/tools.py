"""The agent's tools: plain, safe, local Python functions plus a JSON schema for each.

Lesson: ../agents/tool-calling.html
Every tool reads canned data from agent/data/. Nothing touches the internet or real money.
A tool returns a dict (sent back to the model as JSON) or raises ToolError with a message
the model can read and recover from.
"""
from __future__ import annotations

import hashlib
import json
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

DATA = Path(__file__).parent / "data"


def _load(name: str) -> dict:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


RATES = _load("rates.json")["bdt_per_unit"]
WEATHER = _load("weather.json")["forecasts"]


class ToolError(Exception):
    """A problem the model should hear about (bad city, unknown bus...), not a crash."""


# ---------------------------------------------------------------- the tools

def convert_currency(amount: float, from_currency: str, to_currency: str) -> dict:
    src, dst = from_currency.upper(), to_currency.upper()
    for code in (src, dst):
        if code not in RATES:
            raise ToolError(f"Unknown currency {code!r}. Known: {', '.join(sorted(RATES))}")
    if amount < 0:
        raise ToolError("amount must not be negative")
    result = amount * RATES[src] / RATES[dst]
    return {"amount": amount, "from": src, "to": dst, "result": round(result, 2),
            "note": "example fixed rates, not live"}


def get_weather(city: str) -> dict:
    match = next((c for c in WEATHER if c.lower() == city.strip().lower()), None)
    if match is None:
        raise ToolError(f"No forecast for {city!r}. Known cities: {', '.join(WEATHER)}")
    return {"city": match, "forecast": WEATHER[match], "note": "canned example forecast"}


def calculate_budget(items: list[dict], people: int) -> dict:
    if people < 1:
        raise ToolError("people must be at least 1")
    total = sum(float(item["amount_bdt"]) for item in items)
    return {"items": items, "total_bdt": round(total, 2), "people": people,
            "per_person_bdt": round(total / people, 2)}


class BusDesk:
    """Holds the timetable in memory so bookings can change seats_left during a session."""

    def __init__(self) -> None:
        self.routes = deepcopy(_load("timetable.json")["routes"])
        self.bookings: list[dict] = []

    def _route(self, from_city: str, to_city: str) -> list[dict]:
        key = next((k for k in self.routes if k.lower() == f"{from_city}-{to_city}".lower()), None)
        if key is None:
            raise ToolError(f"No buses from {from_city} to {to_city}. Routes: {', '.join(self.routes)}")
        return self.routes[key]

    def find_buses(self, from_city: str, to_city: str) -> dict:
        buses = sorted(self._route(from_city, to_city), key=lambda b: b["depart"])
        return {"from": from_city, "to": to_city, "buses": buses, "note": "made-up timetable"}

    def book_bus_seat(self, bus_id: str, passengers: int, lead_passenger: str) -> dict:
        bus = next((b for buses in self.routes.values() for b in buses if b["bus_id"] == bus_id), None)
        if bus is None:
            raise ToolError(f"Unknown bus_id {bus_id!r}. Call find_buses first.")
        if not 1 <= passengers <= bus["seats_left"]:
            raise ToolError(f"Only {bus['seats_left']} seats left on {bus_id}.")
        bus["seats_left"] -= passengers
        ref = "BK-" + hashlib.sha1(f"{bus_id}{lead_passenger}{len(self.bookings)}".encode()).hexdigest()[:6].upper()
        booking = {"booking_ref": ref, "bus_id": bus_id, "passengers": passengers,
                   "lead_passenger": lead_passenger, "total_fare_bdt": bus["fare_bdt"] * passengers,
                   "note": "pretend booking: no ticket was bought"}
        self.bookings.append(booking)
        return booking


# ---------------------------------------------------------------- schemas the model sees
# strict=True makes the API guarantee the model's input matches the schema exactly,
# which needs "additionalProperties": false and every property listed in "required".

def _schema(properties: dict) -> dict:
    return {"type": "object", "properties": properties,
            "required": list(properties), "additionalProperties": False}


TOOL_SPECS: list[dict] = [
    {"name": "convert_currency", "strict": True,
     "description": "Convert money between currencies (BDT, USD, EUR, GBP, INR, MYR) using fixed example rates.",
     "input_schema": _schema({"amount": {"type": "number"},
                              "from_currency": {"type": "string", "description": "3-letter code, e.g. BDT"},
                              "to_currency": {"type": "string", "description": "3-letter code, e.g. USD"}})},
    {"name": "get_weather", "strict": True,
     "description": "3-day forecast (Fri, Sat, Sun) for Dhaka, Sylhet, Cox's Bazar or Chattogram.",
     "input_schema": _schema({"city": {"type": "string"}})},
    {"name": "calculate_budget", "strict": True,
     "description": "Add up trip costs in taka and split them between people. Use this instead of doing sums yourself.",
     "input_schema": _schema({
         "items": {"type": "array", "items": _schema({"label": {"type": "string"},
                                                      "amount_bdt": {"type": "number"}})},
         "people": {"type": "integer"}})},
    {"name": "find_buses", "strict": True,
     "description": "List buses on a route with times, AC, fare per seat in taka and seats left.",
     "input_schema": _schema({"from_city": {"type": "string"}, "to_city": {"type": "string"}})},
    {"name": "book_bus_seat", "strict": True,
     "description": "Book seats on a bus. The human is asked to confirm before this runs.",
     "input_schema": _schema({"bus_id": {"type": "string"}, "passengers": {"type": "integer"},
                              "lead_passenger": {"type": "string"}})},
]


@dataclass
class Tool:
    fn: Callable[..., dict]
    needs_confirmation: bool = False   # True for anything with side effects (money, bookings, emails)


def make_registry(desk: BusDesk | None = None) -> dict[str, Tool]:
    desk = desk or BusDesk()
    return {
        "convert_currency": Tool(convert_currency),
        "get_weather": Tool(get_weather),
        "calculate_budget": Tool(calculate_budget),
        "find_buses": Tool(desk.find_buses),
        "book_bus_seat": Tool(desk.book_bus_seat, needs_confirmation=True),
    }


def run_tool(registry: dict[str, Tool], name: str, args: dict[str, Any]) -> dict:
    if name not in registry:
        raise ToolError(f"Unknown tool {name!r}")
    try:
        return registry[name].fn(**args)
    except TypeError as exc:          # wrong or missing arguments
        raise ToolError(f"Bad arguments for {name}: {exc}") from exc
