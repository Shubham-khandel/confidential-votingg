require("@nomicfoundation/hardhat-toolbox");
require("fhevm/tasks");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 1000,
      },
    },
  },
  networks: {
    hardhat: {
      // For local testing with mock encryption
    },
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    sepolia: {
      url: `https://sepolia.infura.io/v3/${process.env.INFURA_API_KEY}`,
      accounts: process.env.MNEMONIC ? { mnemonic: process.env.MNEMONIC } : [],
      chainId: 11155111,
    },
  },
  fhevm: {
    gateway: {
      url: "https://gateway.sepolia.zama.ai/",
    },
  },
};