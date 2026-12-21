"""Local, memory-only exports. No names, contact data or user-controlled paths."""

import csv
import io
from collections import Counter

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas


def safe(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def csv_export(items):
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(
        [
            "session",
            "source",
            "started_utc",
            "ended_utc",
            "title",
            "exercise",
            "set",
            "active_seconds",
            "reps",
            "in_range",
            "unassessed",
            "best_hold_seconds",
            "issues",
            "event",
            "side",
            "correct",
            "peak_degrees",
            "cycle_seconds",
            "event_issue",
        ]
    )
    for item in items:
        for part in item["parts"]:
            prefix = [
                item["id"],
                item["mode"],
                item["started"],
                item["ended"],
                item["title"],
                part["name"],
                part["number"],
                part["seconds"],
                part["reps"],
                part["correct"],
                part["unassessed"],
                part["hold"],
                " | ".join(f"{msg} ({n})" for msg, n in part["issues"].items()),
            ]
            writer.writerow([safe(v) for v in prefix] + [""] * 6)
            for i, e in enumerate(part.get("events", []), start=1):
                writer.writerow(
                    [safe(v) for v in prefix[:7]]
                    + [""] * 6
                    + [i, e["side"], e["correct"], e["peak"], e["seconds"], safe(e["issue"])]
                )
    return out.getvalue().encode("utf-8-sig")


def duration(seconds):
    minutes, second = divmod(int(seconds), 60)
    return f"{minutes:02d}:{second:02d}"


def pdf_export(item):
    output = io.BytesIO()
    pdf = Canvas(output, pagesize=A4)
    pdf.setTitle("AI-Physio | Session report")
    width, height = A4
    ink = "#102439"
    muted = "#475f74"
    teal = "#007964"
    amber = "#a24d09"
    grey = "#8396ac"
    pad = 38
    right = width - pad

    def rect(x, top, w, h, color, r=0):
        pdf.setFillColor(HexColor(color))
        pdf.roundRect(x, height - top - h, w, h, r, stroke=0, fill=1)

    def label(x, top, value, size=10, color=ink, bold=False, limit=None, align=False):
        font = "Helvetica-Bold" if bold else "Helvetica"
        txt = str(value).encode("cp1252", "replace").decode("cp1252")
        if limit and pdf.stringWidth(txt, font, size) > limit:
            while txt and pdf.stringWidth(txt + "...", font, size) > limit:
                txt = txt[:-1]
            txt += "..."
        pdf.setFont(font, size)
        pdf.setFillColor(HexColor(color))
        (pdf.drawRightString if align else pdf.drawString)(x, height - top, txt)

    def header():
        rect(0, 0, width, 80, ink)
        label(pad, 34, "AI-Physio", 20, "#ffffff", True)
        label(pad, 56, "MOVEMENT REPORT", 9, "#72f3d5", True)
        source = {
            "camera": "Camera session",
            "demo": "SIMULATED SESSION",
            "legacy": "Legacy record",
        }[item["mode"]]
        label(right, 34, source, 11, "#72f3d5", True, align=True)
        when = (item["ended"] or item["created"] or "")[:19].replace("T", "  ")
        label(right, 56, when + " UTC", 10, "#e2eaf0", align=True)
        rect(pad, 773, right - pad, 1, "#d5e1ec")
        label(
            pad,
            793,
            "Projected movement rules only. No diagnosis or clinical assessment.",
            9,
            muted,
        )
        label(
            pad,
            809,
            "Scores exclude unassessed cycles. Timed work is reported separately.",
            9,
            muted,
        )
        label(right, 809, f"{pdf.getPageNumber():02d}", 10, ink, True, align=True)

    header()
    label(pad, 127, item["title"], 24, bold=True, limit=right - pad)
    assessed = item["reps"] - item["unassessed"]
    score = f"{item['correct']} / {assessed}" if assessed else "N/A"
    for i, (key, value) in enumerate(
        [
            ("ACTIVE TIME", duration(item["seconds"])),
            ("REPETITIONS", item["reps"]),
            ("IN RANGE", score),
            ("TIMED WORK", duration(item["hold"])),
        ]
    ):
        x = pad + 132 * i
        rect(x, 152, 123, 75, "#edf4f7", 9)
        label(x + 12, 175, key, 8, muted, True)
        label(x + 12, 207, value, 19, ink, True)
    label(pad, 266, "Set breakdown", 16, bold=True)
    for x, txt, color in (
        (pad, "In range", teal),
        (139, "Review", amber),
        (224, "Unassessed", grey),
        (345, "Best timed interval", "#3460bc"),
    ):
        rect(x, 286, 9, 9, color, 2)
        label(x + 14, 294, txt, 9, muted)
    y = 327
    issues = Counter()
    for p in item["parts"]:
        issues.update(p["issues"])
        if y > 700:
            pdf.showPage()
            header()
            y = 122
        label(pad, y, f"{p['name']}   /   Set {p['number']}", 12, ink, True, limit=300)
        label(right, y, duration(p["seconds"]) + " active", 10, muted, align=True)
        x = pad
        rect(x, y + 13, 301, 9, "#e5ecf3", 3)
        if p["timed"]:
            ratio = min(1, p["hold"] / max(1, p["target"]))
            rect(x, y + 13, 301 * ratio, 9, "#3460bc")
            text = f"{p['hold']:.1f} of {p['target']} s"
        else:
            counts = (p["correct"], p["reps"] - p["correct"] - p["unassessed"], p["unassessed"])
            for val, c in zip(counts, (teal, amber, grey), strict=True):
                size = 301 * val / max(1, p["reps"])
                if size > 0:
                    rect(x, y + 13, size, 9, c)
                    x += size
            text = f"{p['reps']} reps   /   {p['unassessed']} unassessed"
        label(right, y + 22, text, 10, muted, align=True)
        y += 59
    if y > 595:
        pdf.showPage()
        header()
        y = 122
    label(pad, y + 14, "Most frequent observations", 15, bold=True)
    for i, (issue, count) in enumerate(issues.most_common(4)):
        label(pad, y + 44 + 24 * i, issue, 11, muted, limit=449)
        label(right, y + 44 + 24 * i, str(count), 11, amber, True, align=True)
    if not issues:
        label(pad, y + 45, "No correction events recorded.", 11, muted)
    if item["mode"] == "legacy":
        label(
            pad,
            y + 75,
            "Historical totals may differ from individual events. Original values are preserved.",
            10,
            muted,
        )
    pdf.save()
    return output.getvalue()
