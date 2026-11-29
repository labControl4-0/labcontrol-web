import { Bell, LayoutDashboard, Settings, Sun, Moon } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useTheme } from 'next-themes';
import UserMenu from './auth/UserMenu';
import BrandMark from './auth/BrandMark';

interface TopNavProps {
  plantName?: string;
}

const TopNav = ({ plantName }: TopNavProps) => {
  const { theme, setTheme } = useTheme();
  const { plantId } = useParams();

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-12 flex items-center justify-between px-5 bg-card/80 backdrop-blur-xl border-b border-border">
      <Link to="/plants" aria-label="LabControl 4.0, back to plants" className="rounded-md">
        <BrandMark textClassName="text-foreground" />
      </Link>

      <div className="absolute left-1/2 -translate-x-1/2">
        <span className="text-sm font-medium text-foreground">{plantName || '...'}</span>
      </div>

      <div className="flex items-center gap-1">
        <Link
          to={plantId ? `/dashboard?plant=${plantId}` : '/dashboard'}
          aria-label="Open dashboard"
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          <LayoutDashboard size={16} />
        </Link>
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
          <Bell size={16} />
        </button>
        <button className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
          <Settings size={16} />
        </button>
        <UserMenu className="ml-1" />
      </div>
    </header>
  );
};

export default TopNav;
