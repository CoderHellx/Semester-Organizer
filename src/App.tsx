import { useEffect, useState } from "react";
import { useActiveSemester, useSemesterData } from "./lib/store";
import { Setup } from "./screens/Setup";
import { Now } from "./screens/Now";
import { Classes } from "./screens/Classes";
import { AddClass } from "./screens/AddClass";
import { ClassDetail } from "./screens/ClassDetail";
import { Settings } from "./screens/Settings";
import { EditClass } from "./screens/EditClass";
import { ImportClass, TransferIn } from "./screens/Incoming";
import { RefineClass } from "./screens/RefineClass";

/** Tiny hash router: #/now, #/classes, #/add, #/class/<id>, #/settings, #/import/<plan>, #/transfer/<data>. Keeps the browser back button working. */
function useRoute(): [string[], (path: string) => void] {
  const read = () => (window.location.hash.replace(/^#\/?/, "") || "now").split("/");
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return [route, (path) => (window.location.hash = `/${path}`)];
}

export default function App() {
  const semester = useActiveSemester();
  const data = useSemesterData(semester?.id);
  const [[page, param], go] = useRoute();

  if (semester === undefined || (semester && data === undefined)) return <div className="loading">Loading…</div>;
  // A "move to another device" link works even before a semester is set up here.
  if (page === "transfer" && param) return <TransferIn packed={param} hasData={semester !== null} onDone={() => go("now")} />;
  if (semester === null) return <Setup />;
  const courses = data ?? [];

  let body;
  if (page === "add") {
    body = <AddClass semester={semester} onDone={(id) => go(`class/${id}`)} onCancel={() => go("classes")} />;
  } else if (page === "class") {
    const c = courses.find((d) => d.course.id === param);
    body = c ? (
      <ClassDetail
        semester={semester}
        data={c}
        onBack={() => go("classes")}
        onEdit={() => go(`edit/${c.course.id}`)}
        onRefine={() => go(`refine/${c.course.id}`)}
      />
    ) : (
      <p>Class not found.</p>
    );
  } else if (page === "edit") {
    const c = courses.find((d) => d.course.id === param);
    body = c ? <EditClass key={c.course.id} data={c} onDone={() => go(`class/${c.course.id}`)} /> : <p>Class not found.</p>;
  } else if (page === "refine") {
    const c = courses.find((d) => d.course.id === param);
    body = c ? <RefineClass key={c.course.id} data={c} onDone={() => go(`class/${c.course.id}`)} /> : <p>Class not found.</p>;
  } else if (page === "import" && param) {
    body = <ImportClass key={param} semester={semester} packed={param} onDone={(id) => go(`class/${id}`)} onCancel={() => go("classes")} />;
  } else if (page === "classes") {
    body = <Classes semester={semester} data={courses} onOpen={(id) => go(`class/${id}`)} onAdd={() => go("add")} />;
  } else if (page === "settings") {
    body = <Settings semester={semester} />;
  } else {
    body = <Now semester={semester} data={courses} onAddClass={() => go("add")} />;
  }

  const tab = ["class", "add", "edit", "import", "refine"].includes(page) ? "classes" : page;
  return (
    <div className="app">
      <nav className="topbar">
        <span className="brand">📚 {semester.name}</span>
        <div className="nav-tabs">
          <a href="#/now" className={tab === "now" ? "on" : ""}>
            Now
          </a>
          <a href="#/classes" className={tab === "classes" ? "on" : ""}>
            Classes
          </a>
          <a href="#/settings" className={tab === "settings" ? "on" : ""}>
            Settings
          </a>
        </div>
      </nav>
      <main>{body}</main>
    </div>
  );
}
