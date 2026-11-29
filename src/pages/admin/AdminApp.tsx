import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminBookingsPage } from './AdminBookingsPage';
import { AdminCalendarPage } from './AdminCalendarPage';
import { AdminProvider } from './AdminContext';
import { AdminInquiriesPage } from './AdminInquiriesPage';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminOverviewPage } from './AdminOverviewPage';
import { AdminReviewsPage } from './AdminReviewsPage';
import { AdminRoomsPage } from './AdminRoomsPage';
import { AdminSettingsPage } from './AdminSettingsPage';
import { AdminShell } from './AdminShell';

/** Code-split Admin application bundle — never loaded on public routes */
export default function AdminApp() {
  return (
    <AdminProvider>
      <Routes>
        <Route index element={<AdminLoginPage />} />
        <Route element={<AdminShell />}>
          <Route path="overview" element={<AdminOverviewPage />} />
          <Route path="inquiries" element={<AdminInquiriesPage />} />
          <Route path="bookings" element={<AdminBookingsPage />} />
          <Route path="calendar" element={<AdminCalendarPage />} />
          <Route path="rooms" element={<AdminRoomsPage />} />
          <Route path="reviews" element={<AdminReviewsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminProvider>
  );
}
