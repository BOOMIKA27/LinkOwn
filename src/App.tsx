/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  doc, 
  setDoc,
  deleteDoc,
  updateDoc,
  getDoc,
  serverTimestamp, 
  orderBy,
  getDocs,
  limit,
  Timestamp
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { nanoid } from 'nanoid';
import { 
  Link2, 
  BarChart3, 
  Plus, 
  Copy, 
  ExternalLink, 
  LogOut, 
  Trash2, 
  TrendingUp, 
  Globe, 
  Smartphone, 
  Monitor,
  ChevronRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldOff,
  Calendar,
  QrCode,
  Download,
  Settings
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeCanvas } from 'qrcode.react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utility ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const APP_URL = process.env.APP_URL || window.location.origin;

// --- Types ---
interface ShortLink {
  id: string;
  shortId: string;
  originalUrl: string;
  creatorUid: string;
  createdAt: any;
  expiresAt?: any;
  isActive: boolean;
  customSlug?: string;
  title?: string;
  clickCount: number;
}

interface ClickEvent {
  id: string;
  timestamp: any;
  browser: string;
  os: string;
  device: string;
  referrer: string;
  country: string;
}

// --- Components ---

const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger', size?: 'sm' | 'md' | 'lg' }>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants = {
      primary: 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20',
      secondary: 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700',
      ghost: 'bg-transparent hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100',
      danger: 'bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20',
    };
    const sizes = {
      sm: 'px-3 py-1.5 text-sm',
      md: 'px-4 py-2',
      lg: 'px-6 py-3 text-lg font-semibold',
    };
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-xl transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);

const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('glass rounded-2xl p-6', className)}>
    {children}
  </div>
);

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full bg-zinc-900/50 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all',
        className
      )}
      {...props}
    />
  )
);

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [links, setLinks] = useState<ShortLink[]>([]);
  const [selectedLink, setSelectedLink] = useState<ShortLink | null>(null);
  const [analytics, setAnalytics] = useState<ClickEvent[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [newUrl, setNewUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [copySuccess, setCopySuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setLinks([]);
      return;
    }

    const q = query(
      collection(db, 'links'),
      where('creatorUid', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const linksData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ShortLink[];
      setLinks(linksData);
    });

    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!selectedLink) {
      setAnalytics([]);
      return;
    }

    const q = query(
      collection(db, 'links', selectedLink.id, 'clicks'),
      orderBy('timestamp', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const analyticsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ClickEvent[];
      setAnalytics(analyticsData);
    });

    return unsubscribe;
  }, [selectedLink]);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Login failed:', error);
    }
  };

  const handleLogout = () => signOut(auth);

  const createLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newUrl) return;

    setIsCreating(true);
    setError(null);
    
    // Use custom slug if provided, otherwise generate one
    const shortId = customSlug.trim() || nanoid(6);
    
    try {
      // Check if custom slug is already taken
      if (customSlug.trim()) {
        const docRef = doc(db, 'links', shortId);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setError('This custom slug is already taken. Please choose another one.');
          setIsCreating(false);
          return;
        }
      }

      const linkData = {
        shortId,
        customSlug: customSlug.trim() || null,
        originalUrl: newUrl.startsWith('http') ? newUrl : `https://${newUrl}`,
        creatorUid: user.uid,
        createdAt: serverTimestamp(),
        expiresAt: expiresAt ? Timestamp.fromDate(new Date(expiresAt)) : null,
        isActive: true,
        title: newTitle || new URL(newUrl.startsWith('http') ? newUrl : `https://${newUrl}`).hostname,
        clickCount: 0
      };

      await setDoc(doc(db, 'links', shortId), linkData);
      setNewUrl('');
      setNewTitle('');
      setCustomSlug('');
      setExpiresAt('');
    } catch (error) {
      console.error('Failed to create link:', error);
      setError('An error occurred while creating the link. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  const toggleLinkStatus = async (link: ShortLink) => {
    try {
      const linkRef = doc(db, 'links', link.id);
      await updateDoc(linkRef, { isActive: !link.isActive });
      setSelectedLink(prev => prev ? { ...prev, isActive: !prev.isActive } : null);
    } catch (error) {
      console.error('Failed to toggle link status:', error);
    }
  };

  const deleteLink = async (linkId: string) => {
    if (!window.confirm('Are you sure you want to delete this link? This action cannot be undone.')) return;
    
    try {
      await deleteDoc(doc(db, 'links', linkId));
      setSelectedLink(null);
    } catch (error) {
      console.error('Failed to delete link:', error);
    }
  };

  const downloadQRCode = () => {
    const canvas = document.getElementById('qr-code-canvas') as HTMLCanvasElement;
    if (!canvas) return;
    
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `qr-code-${selectedLink?.shortId}.png`;
    link.href = url;
    link.click();
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopySuccess(id);
    setTimeout(() => setCopySuccess(null), 2000);
  };

  const chartData = useMemo(() => {
    if (!analytics.length) return [];
    const counts: Record<string, number> = {};
    analytics.forEach(click => {
      if (!click.timestamp) return;
      const date = new Date(click.timestamp.toDate()).toLocaleDateString();
      counts[date] = (counts[date] || 0) + 1;
    });
    return Object.entries(counts).map(([date, count]) => ({ date, count })).reverse();
  }, [analytics]);

  const deviceData = useMemo(() => {
    const counts: Record<string, number> = {};
    analytics.forEach(click => {
      counts[click.device] = (counts[click.device] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [analytics]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full text-center space-y-8"
        >
          <div className="space-y-4">
            <div className="w-20 h-20 bg-emerald-500/10 rounded-3xl flex items-center justify-center mx-auto border border-emerald-500/20">
              <Link2 className="w-10 h-10 text-emerald-500" />
            </div>
            <h1 className="text-5xl font-bold tracking-tighter bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-transparent">
              LinkOwn
            </h1>
            <p className="text-zinc-400 text-lg">
              The privacy-first, self-hosted infrastructure for institutional link management.
            </p>
          </div>
          
          <Card className="space-y-6">
            <p className="text-sm text-zinc-500">
              Sign in with your institutional account to start managing your links securely.
            </p>
            <Button onClick={handleLogin} className="w-full py-4" size="lg">
              Get Started with Google
            </Button>
          </Card>

          <div className="grid grid-cols-3 gap-4 text-xs text-zinc-600 uppercase tracking-widest font-semibold">
            <div className="space-y-2">
              <Globe className="w-4 h-4 mx-auto opacity-50" />
              <span>Sovereignty</span>
            </div>
            <div className="space-y-2">
              <TrendingUp className="w-4 h-4 mx-auto opacity-50" />
              <span>Analytics</span>
            </div>
            <div className="space-y-2">
              <Smartphone className="w-4 h-4 mx-auto opacity-50" />
              <span>Responsive</span>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 glass border-b border-white/5 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Link2 className="w-6 h-6 text-white" />
          </div>
          <span className="text-xl font-bold tracking-tight">LinkOwn</span>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-3 px-3 py-1.5 bg-zinc-900 rounded-full border border-zinc-800">
            <img src={user.photoURL || ''} className="w-6 h-6 rounded-full" referrerPolicy="no-referrer" />
            <span className="text-sm font-medium text-zinc-300">{user.displayName}</span>
          </div>
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0">
            <Settings className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: List & Creation */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Plus className="w-5 h-5 text-emerald-500" />
              Create New Link
            </h2>
            <form onSubmit={createLink} className="space-y-3">
              <Input 
                placeholder="Destination URL (e.g. google.com)" 
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                required
              />
              <Input 
                placeholder="Optional Title" 
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input 
                  placeholder="Custom Slug" 
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value.replace(/[^a-zA-Z0-9-_]/g, ''))}
                />
                <Input 
                  type="datetime-local"
                  placeholder="Expiration Date" 
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="text-xs"
                />
              </div>
              {error && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-xs text-red-500"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}
              <Button type="submit" className="w-full" disabled={isCreating}>
                {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Shorten Link'}
              </Button>
            </form>
          </Card>

          <div className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-sm font-bold uppercase tracking-widest text-zinc-500">Your Links</h2>
              <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full">{links.length}</span>
            </div>
            
            <div className="space-y-3 max-h-[calc(100vh-450px)] overflow-y-auto pr-2 custom-scrollbar">
              <AnimatePresence mode="popLayout">
                {links.map((link) => (
                  <motion.div
                    key={link.id}
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    onClick={() => setSelectedLink(link)}
                    className={cn(
                      'group cursor-pointer p-4 rounded-2xl border transition-all',
                      selectedLink?.id === link.id 
                        ? 'bg-emerald-500/10 border-emerald-500/30' 
                        : 'bg-zinc-900/50 border-zinc-800 hover:border-zinc-700'
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold truncate text-zinc-100">{link.title || link.shortId}</h3>
                        <p className="text-xs text-zinc-500 truncate mt-0.5">{link.originalUrl}</p>
                      </div>
                      <div className="flex flex-col items-end">
                        <div className="flex items-center gap-2">
                          {!link.isActive && <ShieldOff className="w-3 h-3 text-red-500" />}
                          <span className="text-xs font-mono font-bold text-emerald-500">{link.clickCount} clicks</span>
                        </div>
                        <ChevronRight className={cn('w-4 h-4 mt-2 transition-transform', selectedLink?.id === link.id ? 'rotate-90 text-emerald-500' : 'text-zinc-700 group-hover:text-zinc-500')} />
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Right Column: Analytics */}
        <div className="lg:col-span-8">
          <AnimatePresence mode="wait">
            {selectedLink ? (
              <motion.div
                key={selectedLink.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-6"
              >
                {/* Link Details Header */}
                <Card className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                  <div className="space-y-4 flex-1">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-zinc-500 text-sm">
                        <Link2 className="w-4 h-4" />
                        <span>{selectedLink.title}</span>
                        {!selectedLink.isActive && (
                          <span className="flex items-center gap-1 text-red-500 font-bold text-[10px] uppercase tracking-wider bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">
                            <ShieldOff className="w-3 h-3" />
                            Inactive
                          </span>
                        )}
                        {selectedLink.expiresAt && (
                          <span className="flex items-center gap-1 text-amber-500 font-bold text-[10px] uppercase tracking-wider bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                            <Calendar className="w-3 h-3" />
                            Expires: {new Date(selectedLink.expiresAt.toDate()).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <h2 className={cn(
                          "text-2xl font-bold tracking-tight transition-colors",
                          selectedLink.isActive ? "text-emerald-500" : "text-zinc-500"
                        )}>
                          {APP_URL}/{selectedLink.shortId}
                        </h2>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0"
                          onClick={() => copyToClipboard(`${APP_URL}/${selectedLink.shortId}`, selectedLink.id)}
                        >
                          {copySuccess === selectedLink.id ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                        </Button>
                        <a href={`${APP_URL}/${selectedLink.shortId}`} target="_blank" rel="noreferrer">
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                            <ExternalLink className="w-4 h-4" />
                          </Button>
                        </a>
                      </div>
                      <p className="text-sm text-zinc-500 break-all">{selectedLink.originalUrl}</p>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      <Button 
                        variant="secondary" 
                        size="sm" 
                        className="gap-2"
                        onClick={() => toggleLinkStatus(selectedLink)}
                      >
                        {selectedLink.isActive ? <ShieldOff className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                        {selectedLink.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button 
                        variant="danger" 
                        size="sm" 
                        className="gap-2"
                        onClick={() => deleteLink(selectedLink.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </Button>
                    </div>
                  </div>
                  
                  <div className="flex flex-col items-center gap-3">
                    <div className="p-3 bg-white rounded-2xl shadow-xl shadow-white/5">
                      <QRCodeCanvas 
                        id="qr-code-canvas"
                        value={`${APP_URL}/${selectedLink.shortId}`}
                        size={120}
                        level="H"
                        includeMargin={false}
                      />
                    </div>
                    <Button variant="ghost" size="sm" className="gap-2 text-xs w-full" onClick={downloadQRCode}>
                      <Download className="w-3 h-3" />
                      Download QR
                    </Button>
                  </div>

                  <div className="flex gap-4">
                    <div className="text-center px-6 py-3 bg-zinc-900 rounded-2xl border border-zinc-800">
                      <div className="text-2xl font-bold text-white">{selectedLink.clickCount}</div>
                      <div className="text-[10px] uppercase tracking-widest font-bold text-zinc-500">Total Clicks</div>
                    </div>
                  </div>
                </Card>

                {/* Charts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Card className="md:col-span-2 h-[350px] flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="font-bold flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-500" />
                        Click Activity (Last 100)
                      </h3>
                    </div>
                    <div className="flex-1 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                          <XAxis dataKey="date" stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
                          <YAxis stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '12px' }}
                            itemStyle={{ color: '#10b981' }}
                          />
                          <Area type="monotone" dataKey="count" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card className="h-[300px] flex flex-col">
                    <h3 className="font-bold mb-6 flex items-center gap-2">
                      <Monitor className="w-4 h-4 text-emerald-500" />
                      Device Distribution
                    </h3>
                    <div className="flex-1">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={deviceData}
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {deviceData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={['#10b981', '#3b82f6', '#f59e0b', '#ef4444'][index % 4]} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '12px' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card className="h-[300px] overflow-hidden flex flex-col">
                    <h3 className="font-bold mb-4 flex items-center gap-2">
                      <Globe className="w-4 h-4 text-emerald-500" />
                      Recent Referrers
                    </h3>
                    <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                      {analytics.slice(0, 10).map((click) => (
                        <div key={click.id} className="flex items-center justify-between p-2 bg-zinc-900/50 rounded-lg border border-zinc-800/50">
                          <span className="text-xs text-zinc-300 truncate max-w-[150px]">{click.referrer}</span>
                          <span className="text-[10px] text-zinc-500">{click.browser} / {click.os}</span>
                        </div>
                      ))}
                      {analytics.length === 0 && <div className="text-center text-zinc-600 py-10 text-sm italic">No click data yet</div>}
                    </div>
                  </Card>
                </div>
              </motion.div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-20">
                <div className="w-20 h-20 bg-zinc-900 rounded-full flex items-center justify-center border border-zinc-800">
                  <BarChart3 className="w-10 h-10 text-zinc-700" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-zinc-300">Select a link to view analytics</h2>
                  <p className="text-zinc-500 max-w-sm">
                    Detailed insights on clicks, devices, and geographic data will appear here once you select a link from the left.
                  </p>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #27272a;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #3f3f46;
        }
      `}</style>
    </div>
  );
}
