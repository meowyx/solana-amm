# Solana AMM (Automated Market Maker)

A decentralized automated market maker (AMM) built on Solana using the Anchor framework. This AMM implements a constant product formula (x * y = k) for token swaps, liquidity provision, and liquidity removal.

## Overview

This project implements a fully functional AMM with four core operations:
- **Initialize**: Create a new liquidity pool for two tokens
- **Deposit**: Add liquidity to the pool and receive LP tokens
- **Withdraw**: Remove liquidity from the pool by burning LP tokens
- **Swap**: Exchange one token for another at market rates

## Features

- ✅ **Constant Product Formula**: Uses x * y = k pricing model
- ✅ **Liquidity Provision**: Users can add liquidity and receive LP tokens
- ✅ **Token Swaps**: Swap tokens with slippage protection
- ✅ **LP Token Management**: Burn LP tokens to withdraw liquidity
- ✅ **Fee Management**: Configurable swap fees (in basis points)
- ✅ **Pool Locking**: Ability to lock/unlock pools via authority
- ✅ **Slippage Protection**: Built-in minimum output validation
- ✅ **Comprehensive Testing**: Full test suite covering all operations

## Prerequisites

Before you begin, ensure you have the following installed:

- [Rust](https://www.rust-lang.org/tools/install) (latest stable version)
- [Solana CLI](https://docs.solana.com/cli/install-solana-cli-tools) (v1.18+)
- [Anchor Framework](https://www.anchor-lang.com/docs/installation) (v0.32.1)
- [Node.js](https://nodejs.org/) (v16+)
- [Yarn](https://yarnpkg.com/) package manager

## Installation

1. **Clone the repository** (if applicable):
```bash
git clone https://github.com/meowyx/solana-amm
cd solana-amm
```

2. **Install dependencies**:
```bash
yarn install
```

3. **Build the Anchor program**:
```bash
anchor build
```

4. **Run tests**:
```bash
surfpool start

anchor test --skip-local-validator
```

## Project Structure

```
solana-amm/
├── programs/
│   └── solana-amm/
│       └── src/
│           ├── lib.rs              # Main program entry point
│           ├── errors.rs            # Custom error definitions
│           ├── instructions/        # Instruction handlers
│           │   ├── initialize.rs    # Pool initialization
│           │   ├── deposit.rs       # Liquidity provision
│           │   ├── withdraw.rs      # Liquidity removal
│           │   └── swap.rs          # Token swapping
│           └── state/
│               └── config.rs        # Pool configuration struct
├── tests/
│   └── solana-amm.ts                # Test suite
├── Anchor.toml                      # Anchor configuration
└── Cargo.toml                       # Rust dependencies
```

## Instructions

### 1. Initialize

Creates a new AMM pool for two tokens.

**Parameters:**
- `seed: u64` - Unique seed for the pool
- `fee: u16` - Swap fee in basis points (e.g., 300 = 3%)
- `authority: Option<Pubkey>` - Optional pool authority (can lock/unlock pool)

**Accounts:**
- `initializer` - Signer who pays for initialization
- `mint_x` - Token X mint
- `mint_y` - Token Y mint
- `mint_lp` - LP token mint (PDA)
- `vault_x` - Vault for token X (associated token account)
- `vault_y` - Vault for token Y (associated token account)
- `config` - Pool configuration account (PDA)

### 2. Deposit

Add liquidity to the pool and receive LP tokens proportional to your contribution.

**Parameters:**
- `amount: u64` - Amount of LP tokens to mint
- `max_x: u64` - Maximum amount of token X willing to deposit (slippage protection)
- `max_y: u64` - Maximum amount of token Y willing to deposit (slippage protection)

**Behavior:**
- First deposit: Uses exact `max_x` and `max_y` amounts
- Subsequent deposits: Calculates proportional amounts based on current reserves

**Accounts:**
- `user` - Signer providing liquidity
- `mint_x`, `mint_y` - Token mints
- `config` - Pool configuration
- `mint_lp` - LP token mint
- `vault_x`, `vault_y` - Pool vaults
- `user_x`, `user_y` - User's token accounts
- `user_lp` - User's LP token account

### 3. Withdraw

Remove liquidity by burning LP tokens and receiving back proportional token amounts.

**Parameters:**
- `amount: u64` - Amount of LP tokens to burn
- `min_x: u64` - Minimum amount of token X to receive (slippage protection)
- `min_y: u64` - Minimum amount of token Y to receive (slippage protection)

**Accounts:**
- `user` - Signer withdrawing liquidity
- `mint_x`, `mint_y` - Token mints
- `config` - Pool configuration
- `mint_lp` - LP token mint
- `vault_x`, `vault_y` - Pool vaults
- `user_x`, `user_y` - User's token accounts
- `user_lp` - User's LP token account

### 4. Swap

Exchange one token for another using the constant product formula.

**Parameters:**
- `is_x: bool` - `true` to swap X for Y, `false` to swap Y for X
- `amount_in: u64` - Amount of input token
- `min_amount_out: u64` - Minimum amount of output token (slippage protection)

**Accounts:**
- `user` - Signer performing the swap
- `mint_x`, `mint_y` - Token mints
- `config` - Pool configuration
- `vault_x`, `vault_y` - Pool vaults
- `user_x`, `user_y` - User's token accounts

## Usage Examples

### TypeScript/JavaScript Client

```typescript
import { Program, BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

// Initialize pool
await program.methods
  .initialize(seed, fee, null)
  .accounts({
    initializer: wallet.publicKey,
    mintX: mintX,
    mintY: mintY,
    // ... other accounts
  })
  .rpc();

// Deposit liquidity
await program.methods
  .deposit(amount, maxX, maxY)
  .accounts({
    user: wallet.publicKey,
    // ... other accounts
  })
  .rpc();

// Swap tokens
await program.methods
  .swap(true, amountIn, minAmountOut)
  .accounts({
    user: wallet.publicKey,
    // ... other accounts
  })
  .rpc();

// Withdraw liquidity
await program.methods
  .withdraw(amount, minX, minY)
  .accounts({
    user: wallet.publicKey,
    // ... other accounts
  })
  .rpc();
```

## Architecture

### Constant Product Curve

The AMM uses the constant product formula: `x * y = k`

- **Price Discovery**: Prices are determined by the ratio of tokens in the pool
- **No Oracle Needed**: Prices are computed on-chain using reserve balances
- **Impermanent Loss**: Liquidity providers may experience impermanent loss

### Pool Structure

- **Config Account (PDA)**: Stores pool configuration (mints, fee, lock status)
- **LP Mint (PDA)**: LP token mint with config as authority
- **Vault Accounts**: Associated token accounts holding pool reserves
- **Seed-based PDAs**: Each pool identified by a unique seed

### Security Features

- ✅ Account validation via Anchor constraints
- ✅ Slippage protection on all operations
- ✅ Pool locking mechanism
- ✅ Authority verification
- ✅ Comprehensive error handling

## Error Codes

The program defines custom errors in `errors.rs`:

- `PoolLocked` - Pool is locked and cannot be used
- `SlippageExceeded` - Transaction would exceed slippage tolerance
- `InvalidAmount` - Invalid token amount provided
- `InsufficientBalance` - Insufficient balance for operation
- `NoLiquidityInPool` - No liquidity available in pool
- And more...

## Testing

Run the test suite:

```bash
surfpool start
anchor test --skip-local-validator
```

The test suite covers:
- Pool initialization
- Initial and additional liquidity deposits
- Token swaps (both directions)
- Liquidity withdrawals
- Slippage protection validation


## Dependencies

### Rust (Cargo.toml)
- `anchor-lang = "0.32.1"` - Anchor framework
- `anchor-spl = "0.32.1"` - Anchor SPL token integration
- `constant-product-curve` - Constant product formula implementation

### TypeScript (package.json)
- `@coral-xyz/anchor = "^0.32.1"` - Anchor TypeScript client
- `@solana/web3.js = "^1.98.4"` - Solana web3 library 
- `@solana/spl-token = "^0.4.14"` - SPL token library

## Configuration

Edit `Anchor.toml` to configure:
- Program ID
- Cluster settings (localnet/devnet/mainnet)
- Test settings

## License

ISC

## Contributing

Contributions are welcome! Please ensure:
- Code follows Rust/Anchor best practices
- All tests pass
- Error handling is comprehensive
- Code is properly documented

## Disclaimer

This is educational software. Use at your own risk. Always audit smart contracts before using with real funds.

