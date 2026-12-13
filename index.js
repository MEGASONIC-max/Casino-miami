payments: {
  deposit: {
    currency: process.env.DEPOSIT_CURRENCY || 'NGN',
    starsToFiatRate: parseFloat(process.env.STARS_TO_FIAT_RATE || '20'),
    minDepositStars: parseInt(process.env.MIN_DEPOSIT_STARS || '100', 10),
    maxDepositStars: parseInt(process.env.MAX_DEPOSIT_STARS || '50000', 10)
  },
  withdrawal: {
    minWithdrawStars: parseInt(process.env.MIN_WITHDRAW_STARS || '500', 10),
    maxWithdrawStars: parseInt(process.env.MAX_WITHDRAW_STARS || '50000', 10),
    methods: (process.env.WITHDRAW_METHODS || 'bank,opay,paystack_transfer').split(',')
  },
  upload: {
    dir: process.env.UPLOAD_DIR || './uploads',
    maxBytes: parseInt(process.env.UPLOAD_MAX_BYTES || '5000000', 10)
  }
}
