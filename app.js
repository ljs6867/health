// 건강관리 수첩: 탭 전환, 건강일지 저장·조회, 백업
{
  const $ = (i) => document.getElementById(i),
    T = ["stent", "kidney", "neck", "diary"];
  const store = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch {
      return null;
    }
  };
  let tab = "stent";
  const show = (t, top) => {
    if (!T.includes(t)) t = "stent";
    tab = t;
    T.forEach((x) => {
      const on = x === t;
      $("p-" + x).hidden = !on;
      $("t-" + x).setAttribute("aria-selected", on);
      $("t-" + x).tabIndex = on ? 0 : -1;
    });
    $("src").parentElement.hidden = t === "diary";
    store("health-tab", t);
    if (top) scrollTo(0, 0);
  };
  T.forEach((t, n) => {
    $("t-" + t).onclick = () => {
      history.replaceState(null, "", "#" + t);
      show(t, true);
    };
    $("t-" + t).onkeydown = (e) => {
      const s = { ArrowRight: 1, ArrowLeft: 3 }[e.key];
      if (s) {
        const b = $("t-" + T[(n + s) % 4]);
        b.click();
        b.focus();
      }
    };
  });
  addEventListener("hashchange", () => show(location.hash.slice(1), true));

  const today = () => {
    const n = new Date();
    return (
      n.getFullYear() +
      "-" +
      String(n.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(n.getDate()).padStart(2, "0")
    );
  };
  let db,
    base,
    list = [],
    edit = null,
    touched = false,
    last = null,
    F = {},
    max = 100,
    loaded = false;
  const say = (m, bad, undo) => {
    $("msg").textContent = m;
    $("msg").className = bad ? "bad" : "";
    $("undo").hidden = !undo;
  };
  const mk = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const has = (a, b) =>
    String(a || "")
      .toLowerCase()
      .includes(b.toLowerCase());
  const match = (r) =>
    (!F.a || r.date >= F.a) &&
    (!F.b || r.date <= F.b) &&
    (!F.i || has(r.item, F.i)) &&
    (!F.q || has(r.text, F.q));
  const found = () => list.filter(match);
  const draw = () => {
    if (!loaded) return;
    const all = found(),
      any = Object.values(F).some(Boolean);
    $("rows").replaceChildren(
      ...all.slice(0, max).map((r) => {
        const tr = mk("tr"),
          a = mk("td", "a"),
          e = mk("button", "lk", "수정"),
          x = mk("button", "lk del", "삭제");
        e.onclick = () => startEdit(r);
        x.onclick = () => del(r, x);
        a.append(e, x);
        tr.append(mk("td", "", r.date), mk("td", "i", r.item), mk("td", "c", r.text), a);
        return tr;
      }),
    );
    $("tb").hidden = !all.length;
    $("empty").hidden = !!all.length;
    $("empty").textContent = any
      ? "조건에 맞는 기록이 없습니다. 기간이나 검색어를 바꿔 보세요."
      : "아직 기록이 없습니다. 위에서 첫 기록을 저장해 보세요.";
    $("cnt").textContent = all.length ? (any ? "조회 결과 " : "전체 ") + all.length + "건" : "";
    $("more").hidden = all.length <= max;
    $("copy").disabled = !all.length;
  };
  const reset = () => {
    edit = null;
    touched = false;
    $("d").value = today();
    $("i").value = "";
    $("c").value = "";
    $("save").textContent = "저장";
    $("cancel").hidden = true;
  };
  const startEdit = (r) => {
    edit = r.id;
    touched = true;
    $("d").value = r.date;
    $("i").value = r.item;
    $("c").value = r.text;
    $("save").textContent = "수정 저장";
    $("cancel").hidden = false;
    say("기록을 수정하고 있습니다.");
    scrollTo(0, 0);
    $("c").focus({ preventScroll: true });
  };
  const put = (id, v) => db.doc(base + "/" + id).set(v);
  const del = async (r, b) => {
    b.disabled = true;
    try {
      await db.doc(base + "/" + r.id).delete();
      last = r;
      if (edit === r.id) reset();
      say(r.date + " " + r.item + " 기록을 삭제했습니다.", false, true);
      scrollTo(0, 0);
    } catch {
      b.disabled = false;
      say("삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.", true);
      scrollTo(0, 0);
    }
  };
  $("undo").onclick = async () => {
    const { id, ...v } = last;
    $("undo").hidden = true;
    try {
      await put(id, v);
      say("삭제한 기록을 되돌렸습니다.");
    } catch {
      say("되돌리지 못했습니다. 다시 눌러 주세요.", true, true);
    }
  };
  $("d").oninput = () => (touched = true);
  document.addEventListener("visibilitychange", () => {
    if (!touched && !document.hidden) $("d").value = today();
  });
  $("chips").append(
    ...["혈압", "혈당", "체중", "약 복용", "운동", "통증", "식사", "병원 진료"].map((t) => {
      const b = mk("button", "chip", t);
      b.type = "button";
      b.onclick = () => {
        $("i").value = t;
        $("c").focus();
      };
      return b;
    }),
  );
  $("cancel").onclick = () => {
    reset();
    say("수정을 취소했습니다.");
  };
  $("add").onsubmit = async (e) => {
    e.preventDefault();
    if (!db || $("save").disabled) return;
    const item = $("i").value.trim(),
      text = $("c").value.trim();
    if (!item || !text) {
      say("항목과 내용을 입력해 주세요.", true);
      return;
    }
    const old = edit && list.find((r) => r.id === edit),
      id = edit || Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      v = { date: touched ? $("d").value : today(), item, text, at: old ? old.at : Date.now() };
    $("save").disabled = true;
    say("저장하는 중입니다.");
    try {
      await put(id, v);
      reset();
      if (!match(v)) {
        F = {};
        $("find").reset();
      }
      say(v.date + " " + item + " 기록을 저장했습니다.");
      draw();
    } catch {
      say("저장하지 못했습니다. 입력한 내용은 그대로 있으니 다시 눌러 주세요.", true);
    }
    $("save").disabled = false;
  };
  $("find").onsubmit = (e) => {
    e.preventDefault();
    const a = $("f1").value,
      b = $("f2").value;
    if (a && b && a > b) {
      $("cnt").textContent = "시작일이 종료일보다 늦습니다. 날짜를 확인해 주세요.";
      return;
    }
    F = { a, b, i: $("fi").value.trim(), q: $("fq").value.trim() };
    max = 100;
    draw();
    if (loaded) $("cnt").scrollIntoView({ block: "center" });
  };
  $("all").onclick = () => {
    $("find").reset();
    F = {};
    max = 100;
    draw();
  };
  $("more").onclick = () => {
    max += 100;
    draw();
  };
  $("copy").onclick = async () => {
    const q = (s) => {
      s = String(s);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return /[\t\n"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const b = $("copy");
    try {
      await navigator.clipboard.writeText(
        [["일자", "항목", "내용"], ...found().map((r) => [r.date, r.item, r.text])]
          .map((r) => r.map(q).join("\t"))
          .join("\n"),
      );
      b.textContent = "복사했습니다";
    } catch {
      b.textContent = "복사하지 못했습니다";
    }
    setTimeout(() => (b.textContent = "결과 복사"), 2000);
  };

  // 일지는 이 브라우저의 localStorage에 저장합니다.
  const KEY = "health-diary-v1";
  const readAll = () => {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("bad data");
    return v;
  };
  const refresh = (m) => {
    list = Object.entries(m)
      .map(([id, v]) => ({ ...v, id }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.at || 0) - (a.at || 0));
    draw();
  };
  const change = (fn) => {
    const m = readAll();
    fn(m);
    localStorage.setItem(KEY, JSON.stringify(m));
    refresh(m);
  };
  const local = {
    doc: (p) => {
      const id = p.split("/").pop();
      return {
        set: async (v) =>
          change((m) => {
            m[id] = v;
          }),
        delete: async () =>
          change((m) => {
            delete m[id];
          }),
      };
    },
  };
  const connect = () => {
    try {
      const m = readAll();
      base = "diary";
      db = local;
      loaded = true;
      $("save").disabled = false;
      say("");
      refresh(m);
    } catch {
      say(
        "이 브라우저에서 저장된 일지를 읽을 수 없습니다. 개인정보 보호 모드라면 일반 모드로 열어 주세요.",
        true,
      );
    }
  };
  addEventListener("storage", (e) => {
    if (e.key === KEY) connect();
  });

  const note = (t) => ($("bm").textContent = t);
  $("bk").onclick = () => {
    if (!list.length) {
      note("백업할 기록이 없습니다.");
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ app: KEY, records: list }, null, 1)], { type: "application/json" }),
    );
    a.download = "health-diary-" + today() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    note(list.length + "건의 백업 파일을 만들었습니다.");
  };
  $("rs").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const f = $("file").files[0];
    $("file").value = "";
    if (!f) return;
    let ok;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== KEY || !Array.isArray(j.records)) throw 0;
      ok = j.records.filter(
        (x) =>
          x &&
          /^[a-z0-9]{8,40}$/.test(x.id) &&
          /^\d{4}-\d\d-\d\d$/.test(x.date) &&
          typeof x.item === "string" &&
          typeof x.text === "string",
      );
    } catch {
      note("이 앱의 백업 파일이 아닙니다.");
      return;
    }
    try {
      let n = 0;
      change((m) =>
        ok.forEach((x) => {
          if (!Object.hasOwn(m, x.id)) {
            m[x.id] = { date: x.date, item: x.item, text: x.text, at: Number(x.at) || 0 };
            n++;
          }
        }),
      );
      note(n + "건을 불러왔습니다. 이미 있는 기록은 그대로 두었습니다.");
    } catch {
      note("불러오지 못했습니다. 저장 공간을 확인해 주세요.");
    }
  };

  reset();
  $("copy").disabled = true;
  show(location.hash.slice(1) || store("health-tab") || "stent");
  connect();
}
