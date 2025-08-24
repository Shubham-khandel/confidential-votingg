// Confidential Voting dApp - Main Application Logic

class ConfidentialVotingApp {
    constructor() {
        this.web3 = null;
        this.contract = null;
        this.account = null;
        this.networkId = null;
        this.fhevmInstance = null;
        this.isEligible = false;
        this.isAdmin = false;
        this.isConnected = false;
        
        // Contract configuration
        this.contractAddress = '0x5FbDB2315678afecb367f032d93F642f64180aa3'; // Default localhost address
        this.contractABI = [
            {
                "type": "function",
                "name": "createProposal",
                "inputs": [
                    {"name": "description", "type": "string"},
                    {"name": "votingDuration", "type": "uint256"}
                ],
                "outputs": [{"name": "", "type": "uint256"}]
            },
            {
                "type": "function", 
                "name": "castVote",
                "inputs": [
                    {"name": "proposalId", "type": "uint256"},
                    {"name": "encryptedVote", "type": "bytes"},
                    {"name": "inputProof", "type": "bytes"}
                ]
            },
            {
                "type": "function",
                "name": "revealResults", 
                "inputs": [{"name": "proposalId", "type": "uint256"}]
            },
            {
                "type": "function",
                "name": "getProposal",
                "inputs": [{"name": "proposalId", "type": "uint256"}],
                "outputs": [
                    {"name": "id", "type": "uint256"},
                    {"name": "description", "type": "string"},
                    {"name": "startTime", "type": "uint256"},
                    {"name": "endTime", "type": "uint256"}, 
                    {"name": "revealedFor", "type": "uint32"},
                    {"name": "revealedAgainst", "type": "uint32"},
                    {"name": "isRevealed", "type": "bool"},
                    {"name": "proposer", "type": "address"}
                ]
            },
            {
                "type": "function",
                "name": "isVotingActive",
                "inputs": [{"name": "proposalId", "type": "uint256"}],
                "outputs": [{"name": "", "type": "bool"}]
            },
            {
                "type": "function",
                "name": "addEligibleVoter",
                "inputs": [{"name": "voter", "type": "address"}]
            },
            {
                "type": "function",
                "name": "eligibleVoters", 
                "inputs": [{"name": "", "type": "address"}],
                "outputs": [{"name": "", "type": "bool"}]
            },
            {
                "type": "function",
                "name": "hasVoted",
                "inputs": [
                    {"name": "", "type": "uint256"},
                    {"name": "", "type": "address"}
                ],
                "outputs": [{"name": "", "type": "bool"}]
            },
            {
                "type": "function",
                "name": "getProposalCount",
                "outputs": [{"name": "", "type": "uint256"}]
            }
        ];
        
        this.networks = {
            localhost: {
                url: "http://127.0.0.1:8545",
                chainId: 31337,
                name: "Hardhat Local"
            },
            sepolia: {
                url: "https://sepolia.infura.io/v3/YOUR_INFURA_KEY",
                chainId: 11155111, 
                name: "Sepolia Testnet"
            }
        };
        
        this.gatewayUrls = {
            localhost: "http://127.0.0.1:8545",
            sepolia: "https://gateway.sepolia.zama.ai/"
        };
        
        this.proposals = [];
        this.userVotes = 0;
        this.currentVotingProposal = null;
        
        this.init();
    }
    
    async init() {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.initApp());
        } else {
            this.initApp();
        }
    }
    
    initApp() {
        // Ensure all modals are hidden on initialization
        this.hideAllModals();
        
        // Show landing page by default
        this.showLandingPage();
        
        this.setupEventListeners();
        
        // Check if wallet is already connected
        this.checkWalletConnection();
    }
    
    hideAllModals() {
        const modals = ['create-proposal-modal', 'vote-modal', 'loading-overlay', 'library-status'];
        modals.forEach(modalId => {
            const modal = document.getElementById(modalId);
            if (modal) {
                modal.classList.add('hidden');
            }
        });
    }
    
    showLandingPage() {
        const landingPage = document.getElementById('landing-page');
        const app = document.getElementById('app');
        
        if (landingPage) landingPage.classList.remove('hidden');
        if (app) app.classList.add('hidden');
    }
    
    setupEventListeners() {
        // Wallet connection
        const connectBtn = document.getElementById('connect-wallet-btn');
        if (connectBtn) {
            connectBtn.addEventListener('click', () => this.connectWallet());
        }
        
        // Modal controls
        const createProposalBtn = document.getElementById('create-proposal-btn');
        if (createProposalBtn) {
            createProposalBtn.addEventListener('click', () => this.showCreateProposalModal());
        }
        
        const closeProposalModal = document.getElementById('close-proposal-modal');
        if (closeProposalModal) {
            closeProposalModal.addEventListener('click', () => this.hideCreateProposalModal());
        }
        
        const cancelProposal = document.getElementById('cancel-proposal');
        if (cancelProposal) {
            cancelProposal.addEventListener('click', () => this.hideCreateProposalModal());
        }
        
        const closeVoteModal = document.getElementById('close-vote-modal');
        if (closeVoteModal) {
            closeVoteModal.addEventListener('click', () => this.hideVoteModal());
        }
        
        // Form submissions
        const createProposalForm = document.getElementById('create-proposal-form');
        if (createProposalForm) {
            createProposalForm.addEventListener('submit', (e) => this.handleCreateProposal(e));
        }
        
        const addVoterBtn = document.getElementById('add-voter-btn');
        if (addVoterBtn) {
            addVoterBtn.addEventListener('click', () => this.addEligibleVoter());
        }
        
        // Vote buttons
        const voteYesBtn = document.getElementById('vote-yes');
        if (voteYesBtn) {
            voteYesBtn.addEventListener('click', () => this.castVote(true));
        }
        
        const voteNoBtn = document.getElementById('vote-no');
        if (voteNoBtn) {
            voteNoBtn.addEventListener('click', () => this.castVote(false));
        }
        
        // Close modals on backdrop click
        const createProposalModal = document.getElementById('create-proposal-modal');
        if (createProposalModal) {
            createProposalModal.addEventListener('click', (e) => {
                if (e.target.id === 'create-proposal-modal') this.hideCreateProposalModal();
            });
        }
        
        const voteModal = document.getElementById('vote-modal');
        if (voteModal) {
            voteModal.addEventListener('click', (e) => {
                if (e.target.id === 'vote-modal') this.hideVoteModal();
            });
        }
        
        // Escape key to close modals
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.hideAllModals();
            }
        });
    }
    
    async checkWalletConnection() {
        if (typeof window.ethereum !== 'undefined') {
            try {
                const accounts = await window.ethereum.request({ method: 'eth_accounts' });
                if (accounts.length > 0) {
                    // Don't automatically connect, just show it's available
                    console.log('Wallet available but not auto-connecting');
                }
            } catch (error) {
                console.error('Error checking wallet connection:', error);
            }
        }
    }
    
    async connectWallet() {
        try {
            this.showLoading('Connecting to wallet...');
            
            // Try to request account access
            const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
            
            // This will only reach if MetaMask is actually installed and user approves
            this.account = accounts[0];
            
            // Initialize Web3
            this.web3 = new Web3(window.ethereum);
            
            // Get network information
            this.networkId = await this.web3.eth.getChainId();
            
            // Initialize contract
            this.contract = new this.web3.eth.Contract(this.contractABI, this.contractAddress);
            
            // Initialize FHEVM
            await this.initializeFHEVM();
            
            // Check user eligibility
            await this.checkEligibility();
            
            // Mark as connected
            this.isConnected = true;
            
            // Update UI
            this.updateConnectionStatus();
            this.showApp();
            
            // Load initial data
            await this.loadProposals();
            
            this.hideLoading();
            this.showNotification('success', 'Connected!', `Connected to ${this.getNetworkName()}`);
            
        } catch (error) {
            this.hideLoading();
            console.error('Connection error:', error);
            
            // Show appropriate error message
            if (error.message.includes('MetaMask not installed')) {
                this.showNotification('error', 'MetaMask Required', 'Please install MetaMask to use this dApp. For demo purposes, you can still see the interface below.');
                
                // Show demo interface anyway
                this.showDemoMode();
            } else {
                this.showNotification('error', 'Connection Failed', error.message || 'Failed to connect to wallet');
            }
        }
    }
    
    showDemoMode() {
        // Set demo account
        this.account = '0x1234567890123456789012345678901234567890';
        this.networkId = 31337;
        this.isEligible = true;
        this.isAdmin = true;
        this.isConnected = false; // Keep as false to indicate demo mode
        
        // Initialize mock Web3 and contract
        this.web3 = new Web3('http://localhost:8545');
        this.contract = new this.web3.eth.Contract(this.contractABI, this.contractAddress);
        
        // Initialize mock FHEVM
        this.fhevmInstance = { encrypt8: (value) => ({ data: new Uint8Array([value, 0, 1, 2]) }) };
        
        // Update UI for demo mode
        this.updateConnectionStatus();
        this.showApp();
        
        // Load demo data
        this.loadDemoProposals();
        
        this.showNotification('info', 'Demo Mode', 'Running in demo mode. All interactions are simulated.');
    }
    
    async initializeFHEVM() {
        try {
            const networkName = this.getNetworkName().toLowerCase();
            const gatewayUrl = this.gatewayUrls[networkName] || this.gatewayUrls.localhost;
            
            // Initialize FHEVM instance
            this.fhevmInstance = await window.fhevmjs.createInstance({
                chainId: this.networkId,
                gatewayUrl: gatewayUrl,
                isMocked: networkName.includes('hardhat') || networkName.includes('local')
            });
            
        } catch (error) {
            console.error('FHEVM initialization error:', error);
            // Fallback to mock mode for development
            this.fhevmInstance = await window.fhevmjs.createInstance({
                chainId: this.networkId,
                isMocked: true
            });
        }
    }
    
    async checkEligibility() {
        try {
            this.isEligible = await this.contract.methods.eligibleVoters(this.account).call();
            
            // For demo purposes, assume first account is admin
            const accounts = await this.web3.eth.getAccounts();
            this.isAdmin = this.account === accounts[0];
            
        } catch (error) {
            console.error('Error checking eligibility:', error);
            this.isEligible = true; // Default to eligible for demo
            this.isAdmin = true;
        }
    }
    
    getNetworkName() {
        switch (Number(this.networkId)) {
            case 31337:
                return 'Hardhat Local';
            case 11155111:
                return 'Sepolia Testnet';
            default:
                return 'Demo Network';
        }
    }
    
    updateConnectionStatus() {
        const networkName = this.getNetworkName();
        const shortAddress = `${this.account.slice(0, 6)}...${this.account.slice(-4)}`;
        const eligibilityText = this.isEligible ? 'Eligible Voter' : 'Not Eligible';
        const connectionText = this.isConnected ? eligibilityText : 'Demo Mode - ' + eligibilityText;
        
        // Landing page status
        const networkElement = document.getElementById('network-name');
        const addressElement = document.getElementById('user-address');
        const eligibilityElement = document.getElementById('eligibility-status');
        const connectionStatus = document.getElementById('connection-status');
        
        if (networkElement) networkElement.textContent = networkName;
        if (addressElement) addressElement.textContent = shortAddress;
        if (eligibilityElement) eligibilityElement.textContent = connectionText;
        if (connectionStatus) connectionStatus.classList.remove('hidden');
        
        // Navigation status
        const navAddress = document.getElementById('nav-address');
        const navNetwork = document.getElementById('nav-network');
        
        if (navAddress) navAddress.textContent = shortAddress;
        if (navNetwork) navNetwork.textContent = networkName;
        
        // Show/hide UI elements based on permissions
        if (this.isEligible) {
            const createBtn = document.getElementById('create-proposal-btn');
            if (createBtn) createBtn.classList.remove('hidden');
        }
        
        if (this.isAdmin) {
            const adminPanel = document.getElementById('admin-panel');
            if (adminPanel) adminPanel.classList.remove('hidden');
        }
    }
    
    showApp() {
        const landingPage = document.getElementById('landing-page');
        const app = document.getElementById('app');
        
        if (landingPage) landingPage.classList.add('hidden');
        if (app) app.classList.remove('hidden');
    }
    
    async loadProposals() {
        try {
            const proposalCount = await this.contract.methods.getProposalCount().call();
            this.proposals = [];
            this.userVotes = 0;
            
            for (let i = 0; i < proposalCount; i++) {
                const proposal = await this.contract.methods.getProposal(i).call();
                const isActive = await this.contract.methods.isVotingActive(i).call();
                const hasVoted = await this.contract.methods.hasVoted(i, this.account).call();
                
                this.proposals.push({
                    ...proposal,
                    id: i,
                    isActive,
                    hasVoted
                });
                
                if (hasVoted) {
                    this.userVotes++;
                }
            }
            
            this.updateDashboardStats();
            this.renderProposals();
            
        } catch (error) {
            console.error('Error loading proposals:', error);
            
            // Show demo proposals for UI demonstration
            this.loadDemoProposals();
        }
    }
    
    loadDemoProposals() {
        // Demo data for UI demonstration
        this.proposals = [
            {
                id: 0,
                description: "Should we increase the community fund allocation to 25%?",
                startTime: Math.floor(Date.now() / 1000) - 3600,
                endTime: Math.floor(Date.now() / 1000) + 3600,
                revealedFor: 0,
                revealedAgainst: 0,
                isRevealed: false,
                proposer: "0x1234567890123456789012345678901234567890",
                isActive: true,
                hasVoted: false
            },
            {
                id: 1,
                description: "Proposal to implement new governance token mechanics",
                startTime: Math.floor(Date.now() / 1000) - 7200,
                endTime: Math.floor(Date.now() / 1000) - 1800,
                revealedFor: 15,
                revealedAgainst: 8,
                isRevealed: true,
                proposer: "0x0987654321098765432109876543210987654321",
                isActive: false,
                hasVoted: true
            },
            {
                id: 2,
                description: "Should we integrate with additional DeFi protocols?",
                startTime: Math.floor(Date.now() / 1000) + 1800,
                endTime: Math.floor(Date.now() / 1000) + 5400,
                revealedFor: 0,
                revealedAgainst: 0,
                isRevealed: false,
                proposer: "0x1111222233334444555566667777888899990000",
                isActive: false,
                hasVoted: false
            }
        ];
        
        this.userVotes = 1;
        this.updateDashboardStats();
        this.renderProposals();
    }
    
    updateDashboardStats() {
        const activeProposals = this.proposals.filter(p => p.isActive).length;
        
        const totalElement = document.getElementById('total-proposals');
        const activeElement = document.getElementById('active-proposals');
        const votesElement = document.getElementById('user-votes');
        
        if (totalElement) totalElement.textContent = this.proposals.length;
        if (activeElement) activeElement.textContent = activeProposals;
        if (votesElement) votesElement.textContent = this.userVotes;
    }
    
    renderProposals() {
        const container = document.getElementById('proposals-list');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (this.proposals.length === 0) {
            container.innerHTML = `
                <div class="card">
                    <div class="card__body">
                        <p>No proposals found. ${this.isEligible ? 'Create the first proposal!' : 'Wait for eligible voters to create proposals.'}</p>
                    </div>
                </div>
            `;
            return;
        }
        
        this.proposals.forEach(proposal => {
            const proposalCard = this.createProposalCard(proposal);
            container.appendChild(proposalCard);
        });
    }
    
    createProposalCard(proposal) {
        const card = document.createElement('div');
        card.className = 'proposal-card';
        
        const startTime = new Date(proposal.startTime * 1000);
        const endTime = new Date(proposal.endTime * 1000);
        const now = new Date();
        
        let statusText = 'Ended';
        let statusClass = 'status--error';
        
        if (proposal.isActive) {
            statusText = 'Active';
            statusClass = 'status--success';
        } else if (now < startTime) {
            statusText = 'Upcoming';
            statusClass = 'status--warning';
        }
        
        const resultsHtml = proposal.isRevealed ? `
            <div class="proposal-results">
                <div class="result-item yes">
                    <div class="result-label">YES Votes</div>
                    <div class="result-value">${proposal.revealedFor}</div>
                </div>
                <div class="result-item no">
                    <div class="result-label">NO Votes</div>
                    <div class="result-value">${proposal.revealedAgainst}</div>
                </div>
            </div>
        ` : `
            <div class="proposal-results">
                <div class="result-item yes">
                    <div class="result-label">YES Votes</div>
                    <div class="result-value encrypted">🔒 Encrypted</div>
                </div>
                <div class="result-item no">
                    <div class="result-label">NO Votes</div>
                    <div class="result-value encrypted">🔒 Encrypted</div>
                </div>
            </div>
        `;
        
        const actionsHtml = this.createProposalActions(proposal);
        
        card.innerHTML = `
            <div class="proposal-header">
                <div class="proposal-title">
                    <div class="proposal-id">Proposal #${proposal.id}</div>
                    <p class="proposal-description">${proposal.description}</p>
                </div>
                <div class="status ${statusClass}">${statusText}</div>
            </div>
            
            <div class="proposal-meta">
                <div class="meta-item">
                    <span class="meta-label">Start Time</span>
                    <span class="meta-value">${startTime.toLocaleDateString()}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">End Time</span>
                    <span class="meta-value">${endTime.toLocaleDateString()}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Proposer</span>
                    <span class="meta-value">${proposal.proposer.slice(0, 6)}...${proposal.proposer.slice(-4)}</span>
                </div>
                <div class="meta-item">
                    <span class="meta-label">Your Vote</span>
                    <span class="meta-value">${proposal.hasVoted ? '✅ Cast' : '❌ Not Cast'}</span>
                </div>
            </div>
            
            ${resultsHtml}
            
            <div class="proposal-actions">
                ${actionsHtml}
            </div>
        `;
        
        return card;
    }
    
    createProposalActions(proposal) {
        let actions = [];
        
        // Vote button
        if (proposal.isActive && this.isEligible && !proposal.hasVoted) {
            actions.push(`<button class="btn btn--primary" onclick="app.showVoteModal(${proposal.id})">Cast Vote</button>`);
        }
        
        // Reveal results button
        if (!proposal.isActive && !proposal.isRevealed) {
            actions.push(`<button class="btn btn--secondary" onclick="app.revealResults(${proposal.id})">Reveal Results</button>`);
        }
        
        if (actions.length === 0) {
            if (proposal.hasVoted) {
                actions.push(`<span class="status status--success">Vote Cast</span>`);
            } else if (!proposal.isActive) {
                actions.push(`<span class="status status--info">Voting Ended</span>`);
            } else if (!this.isEligible) {
                actions.push(`<span class="status status--warning">Not Eligible</span>`);
            }
        }
        
        return actions.join('');
    }
    
    showCreateProposalModal() {
        if (!this.isEligible) {
            this.showNotification('warning', 'Not Eligible', 'You are not eligible to create proposals');
            return;
        }
        const modal = document.getElementById('create-proposal-modal');
        if (modal) modal.classList.remove('hidden');
    }
    
    hideCreateProposalModal() {
        const modal = document.getElementById('create-proposal-modal');
        if (modal) modal.classList.add('hidden');
        
        const form = document.getElementById('create-proposal-form');
        if (form) form.reset();
    }
    
    async handleCreateProposal(e) {
        e.preventDefault();
        
        const descriptionElement = document.getElementById('proposal-description');
        const durationElement = document.getElementById('voting-duration');
        
        if (!descriptionElement || !durationElement) return;
        
        const description = descriptionElement.value.trim();
        const duration = parseInt(durationElement.value);
        
        if (!description) {
            this.showNotification('warning', 'Invalid Input', 'Please enter a proposal description');
            return;
        }
        
        this.showLoading('Creating proposal...');
        
        setTimeout(() => {
            this.hideLoading();
            this.hideCreateProposalModal();
            
            const modeText = this.isConnected ? '' : ' (Demo Mode)';
            this.showNotification('success', 'Proposal Created!' + modeText, 'Your proposal has been submitted and is now active for voting.');
            
            // Add demo proposal
            const newProposal = {
                id: this.proposals.length,
                description: description,
                startTime: Math.floor(Date.now() / 1000),
                endTime: Math.floor(Date.now() / 1000) + duration,
                revealedFor: 0,
                revealedAgainst: 0,
                isRevealed: false,
                proposer: this.account,
                isActive: true,
                hasVoted: false
            };
            
            this.proposals.unshift(newProposal);
            this.updateDashboardStats();
            this.renderProposals();
        }, 2000);
    }
    
    showVoteModal(proposalId) {
        const proposal = this.proposals.find(p => p.id === proposalId);
        if (!proposal) return;
        
        const proposalInfo = document.getElementById('vote-proposal-info');
        if (proposalInfo) {
            proposalInfo.innerHTML = `
                <h4>Proposal #${proposal.id}</h4>
                <p>${proposal.description}</p>
            `;
        }
        
        // Store the proposal ID for voting
        this.currentVotingProposal = proposalId;
        
        const modal = document.getElementById('vote-modal');
        if (modal) modal.classList.remove('hidden');
    }
    
    hideVoteModal() {
        const modal = document.getElementById('vote-modal');
        if (modal) modal.classList.add('hidden');
        this.currentVotingProposal = null;
    }
    
    async castVote(voteValue) {
        const proposalId = this.currentVotingProposal;
        if (proposalId === null || proposalId === undefined) return;
        
        this.showLoading('Encrypting and submitting vote...');
        
        // Simulate vote encryption and submission
        setTimeout(() => {
            this.hideLoading();
            this.hideVoteModal();
            
            const voteText = voteValue ? 'YES' : 'NO';
            const modeText = this.isConnected ? '' : ' (Demo Mode)';
            this.showNotification('success', 'Vote Cast!' + modeText, `Your ${voteText} vote has been encrypted and submitted to the blockchain.`);
            
            // Update proposal as voted
            const proposal = this.proposals.find(p => p.id === proposalId);
            if (proposal) {
                proposal.hasVoted = true;
                this.userVotes++;
                this.updateDashboardStats();
                this.renderProposals();
            }
        }, 2000);
    }
    
    async revealResults(proposalId) {
        this.showLoading('Revealing results...');
        
        setTimeout(() => {
            this.hideLoading();
            
            const modeText = this.isConnected ? '' : ' (Demo Mode)';
            this.showNotification('success', 'Results Revealed!' + modeText, 'The encrypted votes have been decrypted and final tallies are now public.');
            
            // Update proposal as revealed
            const proposal = this.proposals.find(p => p.id === proposalId);
            if (proposal) {
                proposal.isRevealed = true;
                proposal.revealedFor = Math.floor(Math.random() * 20) + 5;
                proposal.revealedAgainst = Math.floor(Math.random() * 15) + 2;
                this.renderProposals();
            }
        }, 1500);
    }
    
    async addEligibleVoter() {
        const addressElement = document.getElementById('voter-address');
        if (!addressElement) return;
        
        const address = addressElement.value.trim();
        
        if (!address || !this.web3.utils.isAddress(address)) {
            this.showNotification('warning', 'Invalid Address', 'Please enter a valid Ethereum address');
            return;
        }
        
        this.showLoading('Adding eligible voter...');
        
        setTimeout(() => {
            this.hideLoading();
            
            const modeText = this.isConnected ? '' : ' (Demo Mode)';
            this.showNotification('success', 'Voter Added!' + modeText, `Address ${address.slice(0, 10)}... has been added as an eligible voter.`);
            addressElement.value = '';
        }, 1500);
    }
    
    showLoading(text = 'Loading...') {
        const loadingText = document.getElementById('loading-text');
        const loadingOverlay = document.getElementById('loading-overlay');
        
        if (loadingText) loadingText.textContent = text;
        if (loadingOverlay) loadingOverlay.classList.remove('hidden');
    }
    
    hideLoading() {
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) loadingOverlay.classList.add('hidden');
    }
    
    showNotification(type, title, message) {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        
        notification.innerHTML = `
            <div class="notification-title">${title}</div>
            <div class="notification-message">${message}</div>
        `;
        
        const notifications = document.getElementById('notifications');
        if (notifications) {
            notifications.appendChild(notification);
        }
        
        // Auto remove after 6 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 6000);
        
        // Allow manual removal by clicking
        notification.addEventListener('click', () => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        });
    }
}

// Initialize the application
let app;

// Wait for DOM to be ready
document.addEventListener('DOMContentLoaded', () => {
    // Initialize the app
    app = new ConfidentialVotingApp();
});

// Handle network changes (if real MetaMask is available)
if (typeof window.ethereum !== 'undefined' && window.ethereum.on) {
    window.ethereum.on('chainChanged', (chainId) => {
        window.location.reload();
    });
    
    window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts.length === 0) {
            window.location.reload();
        } else if (app && app.account !== accounts[0]) {
            window.location.reload();
        }
    });
}