# Blockchain Voting System

A decentralized voting application built with Solidity, Hardhat, Express, Prisma, PostgreSQL, and Next.js. Votes are recorded on-chain, ensuring transparency and immutability.

## Architecture

```
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│   Next.js    │────▶│   Express    │────▶│   PostgreSQL     │
│   Frontend   │     │   Backend    │     │   (metadata,     │
│              │     │   (API)      │     │    eligibility)  │
└──────┬───────┘     └──────────────┘     └──────────────────┘
       │
       │  ethers.js
       ▼
┌──────────────┐
│  Ethereum    │
│  Smart       │
│  Contract    │
│  (votes,     │
│   tallies)   │
└──────────────┘
```

**Hybrid Model:**
- **Off-chain (PostgreSQL):** Election metadata (title, description, candidate names/images), admin users, eligibility lists, audit logs
- **On-chain (Solidity):** Election registry, candidate IDs, vote tallies, voter → hasVoted mapping, eligibility enforcement, time window enforcement

## Prerequisites

- Node.js >= 18
- PostgreSQL (or Docker)
- MetaMask browser extension

## Quick Setup

### 1. Clone and install dependencies

```bash
# From the voting-dapp directory:

# Install contract dependencies
cd contracts && npm install && cd ..

# Install backend dependencies
cd backend && npm install && cd ..

# Install frontend dependencies
cd frontend && npm install && cd ..
```

### 2. Start PostgreSQL

Using Docker:
```bash
docker run --name voting-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=voting_db -p 5432:5432 -d postgres:16-alpine
```

Or use your local PostgreSQL and create a `voting_db` database.

### 3. Configure environment variables

```bash
# Backend
cp backend/.env.example backend/.env
# Edit backend/.env with your DATABASE_URL if needed

# Frontend
cp frontend/.env.example frontend/.env

# Contracts (optional, for Sepolia)
cp contracts/.env.example contracts/.env
```

### 4. Run database migrations & seed

```bash
cd backend
npx prisma migrate dev --name init
npm run seed
cd ..
```

This creates:
- Admin user: `admin@voting.local` / `admin123`
- Demo election: "Student Council President 2026"

### 5. Start the local blockchain

```bash
cd contracts
npx hardhat node
```

Leave this terminal running. Note the accounts and private keys shown.

### 6. Deploy the smart contract

In a new terminal:
```bash
cd contracts
npx hardhat run scripts/deploy.ts --network localhost
```

Copy the deployed contract address and set it in `frontend/.env`:
```
NEXT_PUBLIC_CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
```

### 7. Start the backend

```bash
cd backend
npm run dev
```

Backend runs at http://localhost:4000

### 8. Start the frontend

```bash
cd frontend
npm run dev
```

Frontend runs at http://localhost:3000

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/voting_db` |
| `JWT_SECRET` | Secret for JWT tokens | `dev-secret-change-me` |
| `PORT` | Server port | `4000` |
| `CORS_ORIGIN` | Allowed CORS origin | `http://localhost:3000` |
| `ENABLE_DEV_SEED` | Enable `/api/admin/seed` endpoint | `true` |

### Frontend (`frontend/.env`)
| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API URL | `http://localhost:4000/api` |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Deployed contract address | — |
| `NEXT_PUBLIC_CHAIN_ID` | Target chain ID | `31337` (Hardhat) |

### Contracts (`contracts/.env`) — Optional
| Variable | Description |
|---|---|
| `SEPOLIA_RPC_URL` | Sepolia RPC endpoint |
| `DEPLOYER_PRIVATE_KEY` | Private key for deployment |

## Demo Script (5-Minute Walkthrough)

### Setup MetaMask for Hardhat
1. Open MetaMask → Add Network manually:
   - Name: Hardhat Local
   - RPC URL: http://127.0.0.1:8545
   - Chain ID: 31337
   - Currency: ETH

2. Import Hardhat account #0 (admin) using its private key from the `npx hardhat node` output
3. Import account #1 (voter) using its private key

### Demo Steps

1. **Admin Login:** Go to http://localhost:3000/admin/login and login with `admin@voting.local` / `admin123`

2. **Create Election:** In the admin dashboard, create a new election with:
   - Title, description, start/end times
   - At least 2 candidates

3. **Add Eligible Voters:** Click "Manage Voters" on the election, paste voter addresses (from Hardhat accounts), and submit

4. **Publish to Chain:** Connect admin wallet (MetaMask account #0), then click "Publish to Chain." This will:
   - Create the election on-chain
   - Set eligible voters on-chain (in batches)
   - Update the backend status

5. **Vote:** Switch to voter account (MetaMask account #1), go to http://localhost:3000, view the election, connect wallet, and vote

6. **View Results:** Navigate to the Results page to see live tallies read directly from the blockchain

## Smart Contract

`contracts/contracts/VotingSystem.sol`

- **Access Control:** OpenZeppelin `AccessControl` with `ADMIN_ROLE`
- **Functions:** `createElection`, `setEligibleVoters`, `vote`, `getElection`, `getVotes`, `getAllVotes`
- **Events:** `ElectionCreated`, `EligibleVoterSet`, `VoteCast`
- **Security:** Time window enforcement, single-vote enforcement, eligibility checks, candidate bounds validation

### Run Tests

```bash
cd contracts
npm test
```

## API Endpoints

### Public
- `GET /api/elections` — List published elections
- `GET /api/elections/:id` — Election details
- `GET /api/elections/:id/eligibility/:address` — Check voter eligibility

### Admin (JWT required)
- `POST /api/admin/login` — Login
- `POST /api/admin/seed` — Create admin user (dev only)
- `POST /api/admin/elections` — Create election
- `PUT /api/admin/elections/:id` — Update election
- `POST /api/admin/elections/:id/eligible` — Set eligible voters
- `POST /api/admin/elections/:id/publish` — Publish to chain
- `GET /api/admin/elections/:id/export-eligible` — Export eligible list

## Docker Compose (Optional)

```bash
# Start PostgreSQL + Backend + Frontend
docker-compose up --build
```

Note: The local Hardhat node must be run separately outside Docker.

## Security & Limitations

- **Demo project:** Not audited for production use
- **Admin JWT stored in localStorage:** In production, use httpOnly cookies
- **No ZK privacy:** Votes are publicly visible on-chain
- **Gas costs:** Each vote costs gas; suitable for local/testnet
- **Single admin key:** In production, use multisig
- **No HTTPS:** Add TLS termination for production deployment

## Optional: Merkle Tree Eligibility (Pattern B)

The current implementation uses **Pattern A** (on-chain allowlist mapping). For large voter lists, consider **Pattern B**:

1. Compute a Merkle tree of eligible voter addresses off-chain
2. Store only the Merkle root on-chain (one `bytes32` per election)
3. Voters provide a Merkle proof when calling `vote()`
4. Contract verifies the proof using OpenZeppelin's `MerkleProof` library

This reduces gas from O(n) `setEligibleVoters` calls to a single O(1) root storage. Voters pay slightly more gas per vote (proof verification) but admin setup is much cheaper.

## Deployment Notes

### Sepolia Testnet
1. Set `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` in `contracts/.env`
2. Run: `cd contracts && npm run deploy:sepolia`
3. Update frontend `NEXT_PUBLIC_CONTRACT_ADDRESS` and set `NEXT_PUBLIC_CHAIN_ID=11155111`

### Vercel (Frontend)
1. Push frontend to GitHub
2. Import in Vercel, set environment variables
3. Deploy

### Render (Backend)
1. Create a Web Service from the backend directory
2. Add PostgreSQL addon
3. Set environment variables
4. Deploy
