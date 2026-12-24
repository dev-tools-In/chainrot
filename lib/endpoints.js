'use strict';

// Every entry was requested on CHECKED. Update the date only after testing the entries again.
const CHECKED = '2026-12-24';

const CHAIN_IDS = {
  'api.etherscan.io': 1,
  'api-sepolia.etherscan.io': 11155111,
  'api-hoodi.etherscan.io': 560048,
  'api-optimistic.etherscan.io': 10,
  'api-sepolia-optimistic.etherscan.io': 11155420,
  'api.polygonscan.com': 137,
  'api-amoy.polygonscan.com': 80002,
  'api.basescan.org': 8453,
  'api-sepolia.basescan.org': 84532,
  'api.arbiscan.io': 42161,
  'api-nova.arbiscan.io': 42170,
  'api-sepolia.arbiscan.io': 421614,
  'api.bscscan.com': 56,
  'api-testnet.bscscan.com': 97,
  'api.lineascan.build': 59144,
  'api.mantlescan.xyz': 5000,
  'api.uniscan.xyz': 130,
  'api.sonicscan.org': 146,
  'api.berascan.com': 80094,
};

const EXPLORER_API =
  /^api(?:-[a-z0-9-]+)?\.(?:etherscan\.io|polygonscan\.com|basescan\.org|arbiscan\.io|bscscan\.com|lineascan\.build|mantlescan\.xyz|uniscan\.xyz|sonicscan\.org|berascan\.com)$/;

const TESTNETS = {
  ropsten: { name: 'Ropsten', since: '2022', use: 'Sepolia', source: 'https://blog.ethereum.org/2022/06/21/testnet-deprecation' },
  rinkeby: { name: 'Rinkeby', since: '2023', use: 'Sepolia', source: 'https://blog.ethereum.org/2022/06/21/testnet-deprecation' },
  kovan: { name: 'Kovan', since: '2022', use: 'Sepolia', source: 'https://blog.ethereum.org/2022/06/21/testnet-deprecation' },
  goerli: { name: 'Goerli', since: '2024', use: 'Sepolia', source: 'https://blog.ethereum.org/2023/11/30/goerli-lts-update' },
  mumbai: { name: 'Polygon Mumbai', since: '2024', use: 'Polygon Amoy', source: 'https://www.alchemy.com/blog/polygon-mumbai-testnet-deprecation' },
  holesky: { name: 'Holesky', since: '2025', use: 'Hoodi (staking) or Sepolia (apps)', source: 'https://blog.ethereum.org/2025/09/01/holesky-shutdown-announcement' },
  alfajores: { name: 'Celo Alfajores', since: '2025', use: 'Celo Sepolia', source: 'https://docs.celo.org/operate/notices/archive/celo-sepolia-launch' },
};

// Providers whose retired-testnet hosts were tested. Other hosts give a warning.
const KNOWN_PROVIDER =
  /(?:^|\.)(?:infura\.io|alchemy\.com|alchemyapi\.io|publicnode\.com|blastapi\.io|base\.org|optimism\.io|arbitrum\.io|ankr\.com|etherscan\.io|polygonscan\.com|basescan\.org|arbiscan\.io|maticvigil\.com|matic\.today|chainstacklabs\.com|linea\.build|scroll\.io|celo-testnet\.org|ethpandaops\.io)$/;

const EXPLORER_SITE = /^(?!api[.-]).*(?:scan\.[a-z]+|explorer\..*)$/;

// Mumbai is also a city, so it counts only beside a blockchain word.
const MUMBAI_CONTEXT = /polygon|matic|rpc|scan|alchemy|infura/;

const POLYGON_NOTICE = 'https://forum.polygon.technology/t/deprecation-of-polygons-public-rpc-endpoints-mainnet-amoy/22014';
const POLYGON_FIX = 'Pick a provider from https://docs.polygon.technology/pos/reference/rpc-endpoints';

const RPCS = {
  'polygon-rpc.com': { why: 'Polygon closed this public RPC on 2026-07-31', fix: POLYGON_FIX, source: POLYGON_NOTICE },
  'rpc-mainnet.polygon.technology': { why: 'Polygon closed this public RPC on 2026-07-31', fix: POLYGON_FIX, source: POLYGON_NOTICE },
  'rpc-amoy.polygon.technology': { why: 'Polygon closed this public RPC on 2026-07-17', fix: POLYGON_FIX, source: POLYGON_NOTICE },
  'rpc-mainnet.maticvigil.com': { why: 'MaticVigil shut down its RPC', fix: POLYGON_FIX, source: 'https://rpc-mainnet.maticvigil.com' },
  'rpc.sepolia.org': { why: 'This public Sepolia RPC answers 404', fix: 'Use another Sepolia RPC, such as https://ethereum-sepolia-rpc.publicnode.com', source: null },
};

function testnetIn(text) {
  for (const word of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (Object.hasOwn(TESTNETS, word)) return word;
  }
  return null;
}

function retiredTestnet(word, level) {
  const net = TESTNETS[word];
  return { rule: 'retired-testnet', level, message: `The ${net.name} testnet closed in ${net.since}`, fix: `Move to ${net.use}`, source: net.source };
}

/**
 * Look up one endpoint.
 * @param {string} host lower-case host name, without a port
 * @param {string} path path as written, or ''
 */
function matchEndpoint(host, path = '') {
  const word = testnetIn(host);
  if (word && (word !== 'mumbai' || MUMBAI_CONTEXT.test(host))) {
    const hit = retiredTestnet(word, KNOWN_PROVIDER.test(host) ? 'error' : 'warning');
    if (EXPLORER_SITE.test(host) && hit.level === 'error') return { ...hit, level: 'warning', note: 'a link to an explorer website, not an API call' };
    return hit;
  }

  if (EXPLORER_API.test(host)) {
    // V2 lives on api.etherscan.io too, so that host needs the V1 path.
    if (host === 'api.etherscan.io' && !/^\/api(?![a-z0-9/_-])/i.test(path)) return null;
    if (/^\/v2(?:\/|$)/.test(path)) return null;
    const id = CHAIN_IDS[host];
    return {
      rule: 'etherscan-v1',
      level: 'error',
      message: 'The Etherscan V1 API is closed. Requests return "You are using a deprecated V1 endpoint"',
      fix: `Use https://api.etherscan.io/v2/api?chainid=${id ?? '<chain id>'} with an Etherscan API key`,
      source: 'https://docs.etherscan.io/v2-migration',
    };
  }

  if (Object.hasOwn(RPCS, host)) {
    const { why, fix, source } = RPCS[host];
    return { rule: 'retired-rpc', level: 'error', message: why, fix, source };
  }

  if (host === 'rpc.ankr.com') {
    const [, chain, rest] = /^\/([a-z0-9_]+)(.*)$/i.exec(path) || [];
    if (!chain) return null;
    const net = testnetIn(chain.replace(/_/g, '-'));
    if (net) return retiredTestnet(net, 'error');
    // Anything after the chain name may be the key, or the start of one.
    if (rest) return null;
    return {
      rule: 'retired-rpc',
      // A warning, because the key may be added somewhere else in the code.
      level: 'warning',
      message: 'Ankr no longer answers without an API key',
      fix: `Use https://rpc.ankr.com/${chain}/<your key>, or another public RPC`,
      source: 'https://www.ankr.com/rpc/',
    };
  }

  if (host.endsWith('.public.blastapi.io')) {
    return {
      rule: 'deprecated-rpc',
      level: 'warning',
      message: 'Blast API has closed. Some of its public endpoints still answer, but others return an error',
      fix: 'Move to another RPC provider',
      source: 'https://blastapi.io/',
    };
  }
  return null;
}

module.exports = { CHECKED, matchEndpoint };
