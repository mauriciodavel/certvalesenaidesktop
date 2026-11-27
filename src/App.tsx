import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { api } from "./api";
import type { User } from "./types";
import Login from "./pages/Login";
import Shell from "./components/Shell";
import Dashboard from "./pages/Dashboard";
import Updates from "./pages/Updates";
import Participant from "./pages/Participant";
import Users from "./pages/Users";
import ChangePassword from "./pages/ChangePassword";
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api<{ user: User }>("/auth/me")
      .then((x) => setUser(x.user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return (
      <div className="loader">
        <span />
      </div>
    );
  if (!user)
    return (
      <Routes>
        <Route path="*" element={<Login onLogin={setUser} />} />
      </Routes>
    );
  if (user.mustChangePassword)
    return <ChangePassword user={user} onChanged={setUser} onLogout={() => setUser(null)} />;
  return (
    <Shell user={user} onLogout={() => setUser(null)}>
      <Routes>
        <Route path="/teorico" element={<Navigate to="/teorico/quantitativo" replace />} />
        <Route path="/teorico/quantitativo" element={<Dashboard mode="teorico" view="quantitativo" />} />
        <Route path="/teorico/desempenho" element={<Dashboard mode="teorico" view="desempenho" />} />
        <Route path="/pratico" element={<Navigate to="/pratico/quantitativo" replace />} />
        <Route path="/pratico/quantitativo" element={<Dashboard mode="pratico" view="quantitativo" />} />
        <Route path="/pratico/desempenho" element={<Dashboard mode="pratico" view="desempenho" />} />
        <Route path="/gap" element={<Navigate to="/gap/quantitativo" replace />} />
        <Route path="/gap/quantitativo" element={<Dashboard mode="gap" view="quantitativo" />} />
        <Route path="/gap/desempenho" element={<Dashboard mode="gap" view="desempenho" />} />
        <Route path="/participante/:candidateKey" element={<Participant />} />
        <Route
          path="/atualizacoes"
          element={user.role === "admin" ? <Updates /> : <Navigate to="/gap" />}
        />
        <Route path="/usuarios" element={user.role === "admin" ? <Users currentUserId={user.id} /> : <Navigate to="/gap" />} />
        <Route path="*" element={<Navigate to="/gap/quantitativo" />} />
      </Routes>
    </Shell>
  );
}
