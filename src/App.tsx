import { Navigate, Route, Routes } from 'react-router-dom';
import { OverlayPage } from './routes/OverlayPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/overlay" replace />} />
      <Route path="/overlay" element={<OverlayPage />} />
      <Route path="*" element={<Navigate to="/overlay" replace />} />
    </Routes>
  );
}
