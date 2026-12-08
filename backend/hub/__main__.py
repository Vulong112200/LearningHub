"""python -m hub [serve|import|check-online|report|build-reference]"""
import json
import sys

from .db import connect


def main(argv: list[str]) -> None:
    cmd = argv[0] if argv else "serve"
    if cmd == "serve":
        import uvicorn
        uvicorn.run("hub.api:app", host="127.0.0.1", port=8000)
    elif cmd == "import":
        from .ingestion import pipeline
        print(json.dumps(pipeline.run_all(connect()), ensure_ascii=False, indent=1))
    elif cmd == "check-online":
        from .ingestion import pipeline
        conn = connect()
        pipeline.register_online(conn)
        for r in pipeline.check_online(conn):
            print(f"{r['source_id']:<20} {r['access_status']:<14} {r['detail']}")
    elif cmd == "build-reference":
        from .validation import reference
        print(reference.build())
    elif cmd == "cert-check":            # python -m hub cert-check [TRACK] [task_id ...] [--volatile] [--check-urls]
        from .modules.cert import content
        args = argv[1:]
        show_volatile = "--volatile" in args
        check_urls = "--check-urls" in args
        args = [a for a in args if a not in ("--volatile", "--check-urls")]
        track = "AWS_DVA_C03"
        if args and args[0] in content.cert_tracks():
            track = args[0]
            args = args[1:]
        tasks = set(args)
        r = content.check_track(track)
        bad = 0
        for kind in ("lessons", "cards", "questions"):
            for i, iss in r[kind].items():
                if tasks and not any(f"_{t.replace('.', '_')}_" in (i or "") for t in tasks):
                    continue
                for code, sev, msg in iss:
                    bad += sev == "error"
                    print(f"{sev:<8}{i}  {code}: {msg}")
        for c in r["coverage"]:
            if not tasks or any(c.startswith(f"skill {t}.") for t in tasks):
                print("coverage", c)
        if show_volatile:
            data = content.load_track(track)
            vols = [(l["id"], l["task_id"], p["en"][:90], [ref["url"] for ref in p.get("references", [])])
                    for l in data["lessons"] if not l.get("excluded")
                    for p in l.get("points", []) if p.get("volatile")]
            print(f"\n--- Volatile items ({len(vols)}) ---")
            for lid, tid, txt, urls in vols:
                print(f"{lid} (Task {tid}): {txt}... | {urls[0] if urls else ''}")
        if check_urls:
            import urllib.request
            data = content.load_track(track)
            urls = sorted({
                ref["url"]
                for grp in (
                    [p for l in data["lessons"] for p in l.get("points", [])],
                    data["cards"],
                    data["questions"],
                )
                for item in grp
                for ref in item.get("references", [])
                if ref.get("url")
            })
            broken = []
            for u in urls:
                try:
                    req = urllib.request.Request(u, method="HEAD", headers={"User-Agent": "LearningHub-CertCheck/1.0"})
                    with urllib.request.urlopen(req, timeout=8) as resp:
                        if resp.status >= 400:
                            broken.append((resp.status, u))
                except Exception as ex:
                    broken.append((str(ex), u))
            print(f"\n--- URL check ({len(urls)} unique URLs, {len(broken)} issues) ---")
            for st, u in broken[:50]:
                print(f"BROKEN  {st}  {u}")
        print(json.dumps({"track": track, **r["counts"]}), "errors:", bad)
    elif cmd == "cert-import":           # python -m hub cert-import [AWS_DVA_C03|AWS_SAA_C03]
        from .modules.cert import importer
        track = argv[1] if len(argv) > 1 else "AWS_DVA_C03"
        print(json.dumps(importer.import_track(connect(), track), ensure_ascii=False))
    elif cmd == "n4-check":
        from .ingestion import knowledge
        r = knowledge.check_n4()
        for e in r["errors"]:
            print("ERROR", e)
        print(json.dumps(r["counts"], ensure_ascii=False), "errors:", len(r["errors"]))
    elif cmd == "n4-import":
        from .ingestion import knowledge
        print(json.dumps(knowledge.import_n4(connect()), ensure_ascii=False))
    elif cmd == "en-check":
        from .modules.english import content
        r = content.check_vstep()
        bad = 0
        for kind in ("cards", "tasks", "questions"):
            for i, iss in r[kind].items():
                for code, sev, msg in iss:
                    bad += sev == "error"
                    print(f"{sev:<8}{i}  {code}: {msg}")
        print(json.dumps(r["counts"], ensure_ascii=False), "errors:", bad)
    elif cmd == "en-import":
        from .modules.english import importer
        print(json.dumps(importer.import_vstep(connect()), ensure_ascii=False))
    elif cmd == "report":
        from .reports import write_reports
        print("\n".join(write_reports(connect())))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
