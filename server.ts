import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, collection, addDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';
import { UAParser } from 'ua-parser-js';
import firebaseConfig from './firebase-applet-config.json' assert { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Client SDK on server
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function startServer() {
  const expressApp = express();
  const PORT = 3000;

  expressApp.use(express.json());

  // Redirection logic
  expressApp.get('/:shortId', async (req, res, next) => {
    const { shortId } = req.params;
    
    // Skip common static asset paths
    if (shortId.includes('.') || shortId === 'api' || shortId === 'dashboard') {
      return next();
    }

    try {
      const linkRef = doc(db, 'links', shortId);
      const linkSnap = await getDoc(linkRef);

      if (linkSnap.exists()) {
        const linkData = linkSnap.data();
        
        // Check if link is active
        if (linkData.isActive === false) {
          return res.status(403).send('This link has been deactivated by the owner.');
        }

        // Check for expiration
        if (linkData.expiresAt) {
          const expiresAt = linkData.expiresAt.toDate();
          if (new Date() > expiresAt) {
            return res.status(410).send('This link has expired.');
          }
        }

        const originalUrl = linkData.originalUrl;

        // Record click analytics asynchronously
        const ua = new UAParser(req.headers['user-agent']).getResult();
        const clickData = {
          linkId: shortId,
          timestamp: serverTimestamp(),
          browser: ua.browser.name || 'Unknown',
          os: ua.os.name || 'Unknown',
          device: ua.device.type || 'desktop',
          referrer: req.headers.referer || 'Direct',
          country: req.headers['cf-ipcountry'] || 'Unknown', // Cloudflare/Proxy header
        };

        // Add click to subcollection
        addDoc(collection(db, 'links', shortId, 'clicks'), clickData).catch(err => console.error('Error recording click:', err));
        
        // Increment click count on the link doc
        updateDoc(linkRef, { clickCount: increment(1) }).catch(err => console.error('Error incrementing click count:', err));

        return res.redirect(originalUrl);
      }
    } catch (error) {
      console.error('Redirection error:', error);
    }
    
    next();
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    expressApp.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    expressApp.use(express.static(distPath));
    expressApp.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  expressApp.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
