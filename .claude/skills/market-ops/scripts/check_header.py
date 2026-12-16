"""Check the body of a selected module header. Print findings and exit 1, or exit 0."""

import sys
from pathlib import Path


def findings(source):
    lines = source.splitlines()
    if not lines or lines[0] != "/*" or "*/" not in lines[1:]:
        return ["Expected a line-one block header with delimiters on their own lines."]
    body = lines[1:lines.index("*/", 1)]
    errors = []
    if len(body) > 12:
        errors.append(f"Header has {len(body)} body lines. Limit is 12 including blanks.")
    for number, line in enumerate(body, start=2):
        if len(line) > 115:
            errors.append(f"Line {number} has {len(line)} columns. Limit is 115.")
        if "\t" in line[:len(line) - len(line.lstrip())]:
            errors.append(f"Line {number} needs space indentation.")
    return errors


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        errors = findings(args.file.read_text(encoding="utf-8"))
    except (OSError, UnicodeError) as exc:
        parser.exit(2, f"{exc}\n")
    for error in errors:
        print(error)
    sys.exit(bool(errors))
