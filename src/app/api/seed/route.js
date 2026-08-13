import { NextResponse } from 'next/server';
import { seedDatabase } from '../../../../scripts/seed';
import { getCredentialsFromHeaders } from '../../../lib/neo4j';

export async function POST(req) {
  try {
    const creds = getCredentialsFromHeaders(req.headers);
    const result = await seedDatabase(creds?.uri, creds?.password);
    return NextResponse.json({ success: true, counts: result.counts });
  } catch (error) {
    console.error('API Seeding failed:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to seed database' },
      { status: 500 }
    );
  }
}
