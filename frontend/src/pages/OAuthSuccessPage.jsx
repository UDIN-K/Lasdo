import React, { useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { account } from '../services/appwrite';
import { loginWithOAuth } from '../services/api';

/**
 * OAuth success callback. Appwrite redirect ke /auth/success dengan query
 * `userId`(&`secret`) — sebagian versi memakai nama `tokenId`.
 */
export default function OAuthSuccessPage() {
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return undefined;
    ran.current = true;

    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const tokenId = params.get('tokenId') || params.get('userId');
        const secret = params.get('secret');
        if (!tokenId || !secret) {
          throw new Error('Missing OAuth credentials');
        }

        await account.createSession({ userId: tokenId, secret });

        // Sinkronkan sesi OAuth ke akun pelanggan Lasdo (tabel customers).
        const { jwt } = await account.createJWT();
        const data = await loginWithOAuth(jwt);
        localStorage.setItem('lasdo_customer_token', data.token);
        localStorage.setItem('lasdo_customer', JSON.stringify(data.customer));

        window.location.replace('/dashboard');
      } catch {
        window.location.replace('/auth/failure');
      }
    })();

    return () => {};
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#006115] via-[#006a18] to-[#005212] text-white flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md bg-white text-[#1a2029] rounded-3xl p-7 shadow-2xl text-center">
        <RefreshCw className="w-7 h-7 animate-spin text-[#00a223] mx-auto mb-4" />
        <h2 className="font-heading text-base font-extrabold">Menyelesaikan login...</h2>
        <p className="text-xs text-slate-500 mt-2">
          Mohon tunggu, jangan tutup halaman ini.
        </p>
      </div>
    </div>
  );
}