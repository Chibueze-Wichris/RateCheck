#!/usr/bin/env python3
"""Generate the RateCheck golden set: 10 synthetic loads (6 clean / 3 fake / 1 legit).

Each fixture is one self-contained envelope: email metadata + bill + RateCon + POD
+ expected verdict. Written as data/golden/<loadId>.json
"""
import json, os, math
from datetime import datetime, timedelta

OUT = os.path.join(os.path.dirname(__file__), "..", "data", "golden")
os.makedirs(OUT, exist_ok=True)

def t(day, hh, mm, offset="-06:00"):
    return f"2026-12-{day:02d}T{hh:02d}:{mm:02d}:00{offset}"

def li(code, desc, amount, qty=None, unit=None):
    d = {"code": code, "description": desc, "amount": amount}
    if qty is not None: d["quantity"] = qty
    if unit is not None: d["unit"] = unit
    return d

def load(load_id, carrier, email_addr, inv, inv_date, items, ratecon, pod, expected,
         recv_day, recv_hh, recv_mm, thread):
    total = round(sum(i["amount"] for i in items), 2)
    bill = {
        "invoiceNumber": inv, "invoiceDate": inv_date, "loadId": load_id,
        "carrierName": carrier, "lineItems": items, "total": total,
    }
    envelope = {
        "messageId": f"msg-{load_id.lower()}",
        "threadId": thread,
        "from": f"billing@{email_addr}",
        "subject": f"Invoice {inv} — Load {load_id}",
        "receivedAt": t(recv_day, recv_hh, recv_mm),
        "attachments": [{
            "filename": f"{inv}.bill.json",
            "contentType": "application/json",
            "contentText": json.dumps(bill, indent=2),
        }],
    }
    fixture = {
        "loadId": load_id, "envelope": envelope,
        "rateCon": ratecon, "pod": pod, "expected": expected,
    }
    with open(os.path.join(OUT, f"{load_id}.json"), "w") as f:
        json.dump(fixture, f, indent=2)
    print(f"  {load_id}: expected {expected['verdict']:11s} disputed ${expected['disputedAmount']:.2f}  (bill ${total:.2f})")

def rc(load_id, linehaul, fuel, free=2, rate=75, acc=None, signed="2026-12-05"):
    return {
        "loadId": load_id, "currency": "USD", "linehaul": linehaul,
        "fuel": fuel, "freeHours": free, "detentionRatePerHour": rate,
        "accessorials": acc or [], "signedAt": signed,
    }

def pod(load_id, day, a_hh, a_mm, d_hh, d_mm, signer="J. Rivera", notes=None, offset="-06:00"):
    p = {
        "loadId": load_id, "deliveryDate": f"2026-12-{day:02d}",
        "arrival": t(day, a_hh, a_mm, offset), "departure": t(day, d_hh, d_mm, offset),
        "signedBy": signer,
    }
    if notes: p["notes"] = notes
    return p

def nopod(load_id, day, signer="J. Rivera"):
    return {"loadId": load_id, "deliveryDate": f"2026-12-{day:02d}",
            "arrival": None, "departure": None, "signedBy": signer,
            "notes": "Signed at delivery; dock times not recorded on this POD form."}

CLEAN = lambda extra="": {"verdict": "CLEAN", "disputedAmount": 0.0, **({"note": extra} if extra else {})}
FAKE = lambda amt, why: {"verdict": "FAKE_FEE", "disputedAmount": float(amt), "note": why}
LEGIT = lambda amt: {"verdict": "LEGIT_FEE", "disputedAmount": 0.0, "note": amt}

print("Generating golden set → data/golden/")

# 1–6 CLEAN ────────────────────────────────────────────────────────────────
load("L-1001", "Blue Ridge Transport", "blueridgeway.com", "88231", "2026-12-11",
     [li("LINEHAUL", "Line haul CHI → ATL", 2000), li("FUEL", "Fuel surcharge", 150)],
     rc("L-1001", 2000, 150), pod("L-1001", 10, 7, 0, 8, 10), CLEAN(),
     11, 14, 3, "thr-1001")

load("L-1002", "Summit Freight Lines", "summitfreight.com", "SF-4412", "2026-12-10",
     [li("LINEHAUL", "Line haul DAL → PHX", 1850), li("FUEL", "Fuel surcharge", 120),
      li("LUMPER", "Lumper fee — receipt attached", 75)],
     rc("L-1002", 1850, 120, acc=[{"code": "LUMPER", "amount": 75}]),
     pod("L-1002", 9, 9, 0, 10, 45, signer="M. Okafor"), CLEAN(),
     10, 16, 22, "thr-1002")

load("L-1003", "Prairie Carriers", "prairiecarriers.com", "PC-903", "2026-12-09",
     [li("LINEHAUL", "Line haul KCM → STL", 2400)],
     rc("L-1003", 2400, None, rate=None), pod("L-1003", 8, 6, 30, 7, 30, signer="D. Nguyen"),
     CLEAN(), 9, 11, 5, "thr-1003")

load("L-1004", "Delta Haulage", "deltahaule.com", "DH-7781", "2026-12-12",
     [li("LINEHAUL", "Line haul ATL → JAX", 1675), li("FUEL", "Fuel surcharge", 95),
      li("LUMPER", "Lumper — Walmart DC 6071", 65)],
     rc("L-1004", 1675, 95, acc=[{"code": "LUMPER", "amount": 65}]),
     pod("L-1004", 11, 8, 0, 9, 20, signer="R. Castillo"), CLEAN(),
     12, 9, 40, "thr-1004")

load("L-1005", "Iron Mile Logistics", "ironmilelog.com", "IM-2205", "2026-12-13",
     [li("LINEHAUL", "Line haul LAX → PHX", 3100), li("FUEL", "Fuel surcharge", 185)],
     rc("L-1005", 3100, 185), pod("L-1005", 12, 5, 45, 7, 5, signer="T. Alvarez"),
     CLEAN(), 13, 15, 12, "thr-1005")

load("L-1006", "Coastal Trucking Co", "coastaltrucking.com", "CT-5566", "2026-12-12",
     [li("LINEHAUL", "Line haul SEA → PDX", 990)],
     rc("L-1006", 990, None, rate=None), pod("L-1006", 11, 13, 0, 13, 50, signer="K. Brooks"),
     CLEAN(), 12, 17, 30, "thr-1006")

# 7 FAKE — detention billed, but wait was inside the 2 free hours ─────────
load("L-1007", "Redwood Carrier", "redwoodcarrier.com", "RC-1180", "2026-12-14",
     [li("LINEHAUL", "Line haul OAK → SAC", 2000), li("FUEL", "Fuel surcharge", 140),
      li("DETENTION", "Detention 2 hrs @ $75.00", 150, qty=2, unit="hr")],
     rc("L-1007", 2000, 140), pod("L-1007", 13, 8, 0, 9, 15, signer="P. Singh"),
     FAKE(150.0, "POD shows a 1.25h wait — inside the 2 free hours"),
     14, 10, 8, "thr-1007")

# 8 FAKE — detention hours overclaimed (POD proves 1 billable hour) ───────
load("L-1008", "Blue Ridge Transport", "blueridgeway.com", "88290", "2026-12-15",
     [li("LINEHAUL", "Line haul CHI → IND", 2000), li("FUEL", "Fuel surcharge", 140),
      li("DETENTION", "Detention 4 hrs @ $75.00", 300, qty=4, unit="hr")],
     rc("L-1008", 2000, 140), pod("L-1008", 14, 6, 0, 9, 0, signer="L. Petrov"),
     FAKE(225.0, "POD proves 1 billable hour ($75); 4 hours ($300) billed"),
     15, 8, 55, "thr-1008")

# 9 FAKE — linehaul overcharge vs signed RateCon ──────────────────────────
load("L-1009", "Gateway Logistics", "gatewaylog.com", "GL-3390", "2026-12-14",
     [li("LINEHAUL", "Line haul MEM → BNA", 2150), li("FUEL", "Fuel surcharge", 150)],
     rc("L-1009", 2000, 150), pod("L-1009", 13, 7, 30, 8, 30, signer="S. Whitfield"),
     FAKE(150.0, "Linehaul billed $2,150; signed RateCon says $2,000"),
     14, 13, 17, "thr-1009")

# 10 LEGIT — detention billed, POD proves it (4.5h wait → 3 billable hrs) ─
load("L-1010", "Prairie Carriers", "prairiecarriers.com", "PC-917", "2026-12-15",
     [li("LINEHAUL", "Line haul KCM → OKC", 2400), li("FUEL", "Fuel surcharge", 160),
      li("DETENTION", "Detention 3 hrs @ $75.00", 225, qty=3, unit="hr")],
     rc("L-1010", 2400, 160), pod("L-1010", 14, 7, 0, 11, 30, signer="D. Nguyen",
                                  notes="Driver held at dock; gate log attached to POD."),
     LEGIT("$225 detention — POD proves 4.5h wait"),
     15, 9, 30, "thr-1010")

print("Done: 10 fixtures.")
