import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminPage } from './routes/AdminPage';
import { OverlayPage } from './routes/OverlayPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/overlay" replace />} />
      <Route path="/admin/*" element={<AdminPage />} />
      <Route path="/overlay" element={<OverlayPage />} />
      <Route path="*" element={<Navigate to="/overlay" replace />} />
    </Routes>
  );
}
