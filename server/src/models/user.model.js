import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid email address'
      ]
    },
    mobile: {
      type: String,
      required: [true, 'Mobile number is required'],
      unique: true,
      trim: true
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false // Never return password hash in queries by default
    },
    role: {
      type: String,
      enum: {
        values: ['driver', 'host', 'admin'],
        message: '{VALUE} is not a valid user role'
      },
      default: 'driver'
    },
    status: {
      type: String,
      enum: {
        values: ['active', 'suspended'],
        message: '{VALUE} is not a valid account status'
      },
      default: 'active'
    },
    profileImage: {
      type: String,
      default: null
    },
    passwordResetOtp: {
      type: String,
      default: null,
      select: false
    },
    passwordResetOtpExpires: {
      type: Date,
      default: null
    },
    passwordResetAttempts: {
      type: Number,
      default: 0
    },
    passwordResetCooldown: {
      type: Date,
      default: null
    },
    passwordResetToken: {
      type: String,
      default: null,
      select: false
    },
    passwordResetExpires: {
      type: Date,
      default: null
    },
    tokenVersion: {
      type: Number,
      default: 0
    },
    hostLocation: {
      type: String,
      trim: true,
      default: null
    },
    hostConnectors: {
      type: [String],
      default: []
    }
  },
  {
    timestamps: true
  }
);

// Single field indexes (email and mobile unique indexes are defined in field schemas)
userSchema.index({ role: 1 });
userSchema.index({ status: 1 });
userSchema.index({ passwordResetToken: 1 });

/**
 * Pre-save middleware to securely hash password before storing
 */
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

/**
 * Instance method to compare plain text password with stored hash
 */
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) {
    throw new Error('Password hash not selected in query');
  }
  return await bcrypt.compare(candidatePassword, this.password);
};

/**
 * Sanitize user object for JSON serialization (removes sensitive internals)
 */
userSchema.methods.toJSON = function () {
  const userObject = this.toObject();
  delete userObject.password;
  delete userObject.passwordResetToken;
  delete userObject.passwordResetExpires;
  delete userObject.passwordResetOtp;
  delete userObject.passwordResetOtpExpires;
  delete userObject.passwordResetAttempts;
  delete userObject.passwordResetCooldown;
  delete userObject.__v;
  return userObject;
};

export const User = mongoose.model('User', userSchema);
export default User;
