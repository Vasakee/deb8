use anchor_lang::prelude::*;

declare_id!("5WDYnoR7sUgJG1oBtpHt7xW75Q3Zf27TrPisXvXL3muA");

#[program]
pub mod deb8_verdicts {
    use super::*;

    /// Permanently commits an AI debate verdict, conviction score, risk clearance,
    /// entry price, and SHA-256 CoinGecko evidence hash to a Solana PDA.
    pub fn record_verdict(
        ctx: Context<RecordVerdict>,
        asset_mint: Pubkey,
        symbol: String,
        verdict: u8,
        conviction: u8,
        risk_clearance: u8,
        price_micro_usd: u64,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        require!(
            !symbol.trim().is_empty() && symbol.len() <= 16,
            Deb8Error::InvalidSymbol
        );
        require!(verdict <= 2, Deb8Error::InvalidVerdict);
        require!(conviction <= 100, Deb8Error::InvalidConviction);
        require!(risk_clearance <= 2, Deb8Error::InvalidRiskClearance);

        let record = &mut ctx.accounts.verdict_record;
        let clock = Clock::get()?;

        record.authority = ctx.accounts.authority.key();
        record.asset_mint = asset_mint;
        record.symbol = symbol.trim().to_string();
        record.verdict = verdict;
        record.conviction = conviction;
        record.risk_clearance = risk_clearance;
        record.price_micro_usd = price_micro_usd;
        record.evidence_hash = evidence_hash;
        record.recorded_at = clock.unix_timestamp;
        record.bump = ctx.bumps.verdict_record;

        emit!(VerdictCommitted {
            authority: record.authority,
            asset_mint,
            symbol: record.symbol.clone(),
            verdict,
            conviction,
            risk_clearance,
            price_micro_usd,
            evidence_hash,
            recorded_at: record.recorded_at,
        });

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(asset_mint: Pubkey)]
pub struct RecordVerdict<'info> {
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + VerdictRecord::INIT_SPACE,
        seeds = [b"verdict", authority.key().as_ref(), asset_mint.as_ref()],
        bump
    )]
    pub verdict_record: Account<'info, VerdictRecord>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct VerdictRecord {
    pub authority: Pubkey,
    pub asset_mint: Pubkey,
    #[max_len(16)]
    pub symbol: String,
    pub verdict: u8,
    pub conviction: u8,
    pub risk_clearance: u8,
    pub price_micro_usd: u64,
    pub evidence_hash: [u8; 32],
    pub recorded_at: i64,
    pub bump: u8,
}

#[event]
pub struct VerdictCommitted {
    pub authority: Pubkey,
    pub asset_mint: Pubkey,
    pub symbol: String,
    pub verdict: u8,
    pub conviction: u8,
    pub risk_clearance: u8,
    pub price_micro_usd: u64,
    pub evidence_hash: [u8; 32],
    pub recorded_at: i64,
}

#[error_code]
pub enum Deb8Error {
    #[msg("Symbol must be 1 to 16 characters.")]
    InvalidSymbol,
    #[msg("Verdict must be 0 (AVOID), 1 (WATCH), or 2 (BUY).")]
    InvalidVerdict,
    #[msg("Conviction must be 0 to 100.")]
    InvalidConviction,
    #[msg("Risk clearance must be 0 (BLOCK), 1 (CAUTION), or 2 (PASS).")]
    InvalidRiskClearance,
}
