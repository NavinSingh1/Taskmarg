'use client';
import { APP_NAME } from '@trestle/shared';
import { useEffect } from 'react';

/** App pages are named after data that loads in the browser, so their titles are set there. */
export const useTitle = (title: string) => useEffect(() => { document.title = `${title} | ${APP_NAME}`; }, [title]);
