import { Link } from 'react-router-dom';
import { useTitle } from '../state';

export default function NotFound() {
  useTitle('Page not found');
  return (
    <div className="px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-gray-600">The link may be old, or the page may have moved.</p>
      <Link to="/" className="btn-primary mt-6">Go to the home page</Link>
    </div>
  );
}
