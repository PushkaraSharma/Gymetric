"""Check store-listing field lengths in a listing markdown file."""
import re, sys
text = open(sys.argv[1] if len(sys.argv) > 1 else "v2.3.0.md", encoding="utf-8").read()
blocks = re.findall(r"```\n(.*?)\n```", text, re.S)
cells = dict(re.findall(r"\| (App name|Subtitle|Keywords|Short description) \| \d+ \| `([^`]*)`", text))
checks = [("What's New (App Store)", blocks[0], 4000), ("What's New (Play)", blocks[1], 500),
          ("Promotional text", blocks[2], 170), ("Description", blocks[3], 4000)]
checks += [(k, v, {"App name": 30, "Subtitle": 30, "Keywords": 100, "Short description": 80}[k]) for k, v in cells.items()]
ok = True
for name, value, limit in checks:
    n = len(value); ok &= n <= limit
    print(f"{'OK ' if n <= limit else 'OVER'} {name}: {n}/{limit}")
sys.exit(0 if ok else 1)
