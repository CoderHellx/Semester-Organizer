import { useEffect, useState } from "react";
import { useActiveSemester, useSemesterData } from "./lib/store";
import { Setup } from "./screens/Setup";
import { Now } from "./screens/Now";
import { Classes } from "./screens/Classes";
import { AddClass } from "./screens/AddClass";
import { ClassDetail } from "./screens/ClassDetail";
import { Settings } from "./screens/Settings";
import { EditClass } from "./screens/EditClass";

/** Tiny hash router: #/now, #/classes, #/add, #/class/<id>, #/settings. Keeps the browser back button working. */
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
  if (semester === null) return <Setup />;
  const courses = data ?? [];

  let body;
  if (page === "add") {
    body = <AddClass semesterId={semester.id} onDone={(id) => go(`class/${id}`)} onCancel={() => go("classes")} />;
  } else if (page === "class") {
    const c = courses.find((d) => d.course.id === param);
    body = c ? (
      <ClassDetail semester={semester} data={c} onBack={() => go("classes")} onEdit={() => go(`edit/${c.course.id}`)} />
    ) : (
      <p>Class not found.</p>
    );
  } else if (page === "edit") {
    const c = courses.find((d) => d.course.id === param);
    body = c ? <EditClass key={c.course.id} data={c} onDone={() => go(`class/${c.course.id}`)} /> : <p>Class not found.</p>;
  } else if (page === "classes") {
    body = <Classes semester={semester} data={courses} onOpen={(id) => go(`class/${id}`)} onAdd={() => go("add")} />;
  } else if (page === "settings") {
    body = <Settings semester={semester} />;
  } else {
    body = <Now semester={semester} data={courses} onAddClass={() => go("add")} />;
  }

  const tab = page === "class" || page === "add" || page === "edit" ? "classes" : page;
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
