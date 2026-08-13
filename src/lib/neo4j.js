import neo4j from 'neo4j-driver';

// Cache the driver in development to prevent connection leaks on hot-reload
let globalDriver = null;

if (typeof window === 'undefined') {
  // We are on the server side
  if (process.env.NODE_ENV === 'production') {
    // In production, don't use global
  } else {
    if (!global._neo4jDriver) {
      global._neo4jDriver = null;
    }
    globalDriver = global._neo4jDriver;
  }
}

/**
 * Gets a Neo4j driver instance.
 * Supports custom credentials (for runtime user credentials) or fallback to env vars.
 */
export function getDriver(customUri, customPassword) {
  if (customUri && customPassword) {
    return neo4j.driver(
      customUri,
      neo4j.auth.basic('cognodb', customPassword)
    );
  }

  const uri = process.env.COGNODB_URI;
  const password = process.env.COGNODB_PASSWORD;
  const username = process.env.COGNODB_USERNAME || 'cognodb';

  if (!uri || !password) {
    throw new Error('DATABASE_UNCONFIGURED');
  }

  // In production, create a driver per call or cache it
  if (process.env.NODE_ENV === 'production') {
    if (!globalDriver) {
      globalDriver = neo4j.driver(uri, neo4j.auth.basic(username, password));
    }
    return globalDriver;
  } else {
    if (!global._neo4jDriver) {
      global._neo4jDriver = neo4j.driver(uri, neo4j.auth.basic(username, password));
    }
    return global._neo4jDriver;
  }
}

/**
 * Extracts connection credentials from request headers or environment variables.
 */
export function getCredentialsFromHeaders(reqHeaders) {
  const customUri = reqHeaders.get('x-database-uri');
  const customPassword = reqHeaders.get('x-database-password');
  
  if (customUri && customPassword) {
    return { uri: customUri, password: customPassword };
  }
  return null;
}

/**
 * Utility helper to execute a Cypher query and return formatted results.
 * Automatically manages session lifecycle and dynamic credentials.
 */
export async function runQuery(query, params = {}, credentials = null) {
  let driver;
  let isCustom = false;
  
  try {
    if (credentials?.uri && credentials?.password) {
      driver = getDriver(credentials.uri, credentials.password);
      isCustom = true;
    } else {
      driver = getDriver();
    }
  } catch (err) {
    if (err.message === 'DATABASE_UNCONFIGURED') {
      return { 
        error: 'DATABASE_UNCONFIGURED', 
        message: 'Database environment variables are not set. Configure .env.local or provide credentials in the UI.' 
      };
    }
    throw err;
  }

  const session = driver.session();
  try {
    const result = await session.run(query, params);
    return { records: result.records };
  } catch (error) {
    console.error('CognoDB Cypher query error:', error);
    
    // Check for common connection errors
    const errorMsg = error.message || '';
    let errorCode = 'DATABASE_UNREACHABLE';
    if (errorMsg.includes('Unauthorized') || errorMsg.includes('auth') || errorMsg.includes('credentials')) {
      errorCode = 'DATABASE_UNAUTHORIZED';
    }
    
    return { 
      error: errorCode, 
      message: errorMsg 
    };
  } finally {
    await session.close();
    // If we spun up a temporary driver for custom credentials, close it immediately
    if (isCustom && driver) {
      await driver.close();
    }
  }
}
