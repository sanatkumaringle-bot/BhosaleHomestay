import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { PublicDataProvider } from './context/PublicDataContext';
import { PublicLayout } from './components/public/PublicLayout';
import { HomePage } from './pages/public/HomePage';
import { RoomsPage } from './pages/public/RoomsPage';
import { RoomDetailPage } from './pages/public/RoomDetailPage';
import { FoodPage } from './pages/public/FoodPage';
import { ExplorePage } from './pages/public/ExplorePage';
import { GalleryPage } from './pages/public/GalleryPage';
import { ReviewsPage } from './pages/public/ReviewsPage';
import { AboutPage } from './pages/public/AboutPage';
import { PlanPage } from './pages/public/PlanPage';
import { BookPage } from './pages/public/BookPage';
import { ContactPage } from './pages/public/ContactPage';
import { NotFoundPage } from './pages/public/NotFoundPage';

// Private Host Admin Panel is strictly code-split and never bundled into public routes
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

function AdminLoadingFallback() {
  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-cream text-ink">
      <div className="glass-card rounded-3xl px-8 py-6 text-center shadow-lg">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-laterite/30 border-t-laterite" />
        <p className="text-sm font-medium text-ink/80">Loading Host Admin Panel…</p>
      </div>
    </div>
  );
}

function PublicRouteShell() {
  return (
    <PublicDataProvider>
      <PublicLayout />
    </PublicDataProvider>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <Routes>
          {/* Private Host Admin Panel (separate layout, code-split) */}
          <Route
            path="/admin/*"
            element={
              <Suspense fallback={<AdminLoadingFallback />}>
                <AdminApp />
              </Suspense>
            }
          />

          {/* Public Official Website */}
          <Route element={<PublicRouteShell />}>
            <Route index element={<HomePage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/rooms/:roomId" element={<RoomDetailPage />} />
            <Route path="/food" element={<FoodPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/gallery" element={<GalleryPage />} />
            <Route path="/reviews" element={<ReviewsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/plan" element={<PlanPage />} />
            <Route path="/book" element={<BookPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </HelmetProvider>
  );
}
