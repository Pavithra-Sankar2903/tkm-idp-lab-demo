import '@backstage/cli/asset-types';
import ReactDOM from 'react-dom/client';
import App from './App';
import '@backstage/ui/css/styles.css';

// Required for http://EC2-IP (not a secure context). Trusted HTTPS hostname would also work.
// Browsers only expose crypto.randomUUID in secure contexts (https / localhost).
if (typeof globalThis.crypto?.randomUUID !== 'function') {
  const cryptoObj = globalThis.crypto || ((globalThis as any).crypto = {});
  cryptoObj.randomUUID = function randomUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(App.createRoot());
