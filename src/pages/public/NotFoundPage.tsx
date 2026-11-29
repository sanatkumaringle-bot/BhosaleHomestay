import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { SeoHead } from '../../components/public/SeoHead';

export function NotFoundPage() {
  return (
    <>
      <SeoHead
        title="Page Not Found — Bhosale Holiday and Stay"
        description="The page you requested could not be found at Bhosale Holiday and Stay in Ratnagiri."
        path="/404"
      />
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-sand text-laterite flex items-center justify-center mb-5">
          <Compass className="w-8 h-8" aria-hidden="true" />
        </div>
        <h1 className="font-display font-extrabold text-3xl text-kokum">Page Not Found</h1>
        <p className="mt-2 text-sm text-ink/75">
          That coastal trail does not exist. Let’s take you back to Bhosale Holiday and Stay.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Go Home
          </Link>
          <Link
            to="/rooms"
            className="inline-flex items-center gap-2 rounded-full bg-white border border-kokum/15 px-5 py-3 text-sm font-semibold text-kokum"
          >
            View Rooms
          </Link>
        </div>
      </div>
    </>
  );
}
