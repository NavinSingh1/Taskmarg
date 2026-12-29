import { notFound } from 'next/navigation';

/** Unknown addresses inside the app keep the sidebar around the message. */
export default function MissingPage() { notFound(); }
