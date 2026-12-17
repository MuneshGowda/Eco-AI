import { NavLink, Outlet } from "react-router-dom";
import { Waves, LayoutDashboard, Map as MapIcon, Compass, Bot, ClipboardList, Bell } from "lucide-react";
import { hasSupabase } from "../services/supabase.js";

const links = [
  { to: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { to: "/map", label: "Ocean map", short: "Map", icon: MapIcon },
  { to: "/prediction", label: "Drift prediction", short: "Drift", icon: Compass },
  { to: "/agent", label: "AI Agent", short: "Agent", icon: Bot },
  { to: "/observations", label: "Observations", short: "Reports", icon: ClipboardList },
  { to: "/alerts", label: "Alerts", short: "Alerts", icon: Bell },
];

export default function Layout() {
  return (
    <div className="min-h-screen lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-abyss px-5 py-6 text-white lg:flex">
        <div className="mb-10 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-tide">
            <Waves size={22} />
          </span>
          <div>
            <p className="font-display text-xl font-bold leading-none">Eco-AI</p>
            <p className="mt-1 text-xs text-white/60">Microplastic tracker</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                  isActive ? "bg-white/10 text-glass" : "text-white/70 hover:bg-white/5 hover:text-white"
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <p className="rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-white/60">
          Data source: {hasSupabase ? "Supabase database" : "local sample dataset (100 sites)"}
        </p>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-[1000] flex items-center gap-2 bg-abyss px-4 py-3 text-white lg:hidden">
        <Waves size={20} className="text-glass" />
        <span className="font-display text-lg font-bold">Eco-AI</span>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-8">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-[1000] grid grid-cols-6 border-t border-white/10 bg-abyss text-white lg:hidden">
        {links.map(({ to, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[11px] ${isActive ? "text-glass" : "text-white/60"}`
            }
          >
            <Icon size={20} />
            {short}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
