use solana_program::{
    account_info::{AccountInfo, next_account_info},
    entrypoint,
    entrypoint::ProgramResult,
    instruction::{AccountMeta, Instruction},
    program::invoke,
    pubkey::Pubkey,
};

// Program entry point - all Solana programs start here
entrypoint!(process_instruction);

/// CPI contract - demonstrates Cross-Program Invocation
/// This program doesn't do any math itself. Instead, it calls another program (double contract)
/// to handle the actual counter logic. This shows program composition in Solana.
pub fn process_instruction(
    _program_id: &Pubkey,     // Our CPI program's address (unused)
    accounts: &[AccountInfo], // Accounts passed to this program
    _instruction_data: &[u8], // Additional data (unused in this example)
) -> ProgramResult {
    // Extract the accounts we need for the CPI call
    let mut itr = accounts.iter();
    let data_account = next_account_info(&mut itr)?; // Account storing the counter data
    let double_contract_address = next_account_info(&mut itr)?; // Address of the program we want to call

    // Build an instruction to call the double contract
    // This is the same format as instructions from client code
    let instruction = Instruction {
        program_id: *double_contract_address.key, // Which program to call
        accounts: vec![AccountMeta {
            // What accounts to pass
            is_signer: true,   // Data account needs to sign
            is_writable: true, // Data account will be modified
            pubkey: *data_account.key,
        }],
        data: vec![], // No additional data needed
    };

    // This is the CPI call - invoke() executes the instruction
    // The double contract will receive the data_account and modify it
    invoke(&instruction, &[data_account.clone()])?;

    Ok(()) // CPI completed successfully
}
