import io

p = 'scripts/audit-live-anon-ug24.mjs'
s = io.open(p, encoding='utf-8').read()

anchor = "\t\t\ton: el.classList.contains('rn-on'),\n"
assert anchor in s, repr([l for l in s.split('\n') if 'rn-on' in l])
seen = (
    "\t\t\t\t// A plate only shines while it is on screen, so the on/off rule applies\n"
    "\t\t\t\t// to the ones a visitor can actually see.\n"
    "\t\t\t\tseen: (() => {\n"
    "\t\t\t\t\tconst box = el.getBoundingClientRect();\n"
    "\t\t\t\t\treturn box.bottom > 0 && box.top < window.innerHeight;\n"
    "\t\t\t\t})(),\n"
)
s = s.replace(anchor, anchor + seen, 1)

old = "\t\t\t`${plates.filter((r) => r.on).length}/${plates.length} switched on`\n\t\t);"
assert old in s
new = "\t\t\t`${seen.length ? seen.filter((r) => r.on).length : 0}/${seen.length} on-screen plates switched on`\n\t\t);"
s = s.replace(old, new, 1)
s = s.replace(
    "\t\tplates.filter((r) => r.on).length === plates.length || plates.length === 0,",
    "\t\tseen.every((r) => r.on),",
    1,
)
s = s.replace(
    "\tconst seen = plates.filter((r) => r.seen);",
    "",
)
s = s.replace(
    "\tconst previews = rows.filter((r) => r.plate);",
    "\tconst previews = rows.filter((r) => r.plate);\n\tconst seen = plates.filter((r) => r.seen);",
    1,
)
s = s.replace(
    "const build = health?.build ?? health?.commit ?? health?.sha ?? JSON.stringify(health ?? {});",
    "const raw = JSON.stringify(health ?? {});\nconst build = health?.build ?? health?.commit ?? health?.sha ?? raw.slice(0, 140);",
)
s = s.replace(
    "console.log(`live build: ${String(build).slice(0, 120)}`);",
    "console.log(`live build: ${typeof build === 'string' ? build : raw.slice(0, 160)}`);",
)
io.open(p, 'w', encoding='utf-8').write(s)
print('patched')
