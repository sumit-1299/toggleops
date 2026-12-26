import mongoose from 'mongoose';

export const SETTING_KINDS = ['feature_flag', 'configuration'];
export const SETTING_TYPES = ['boolean', 'string', 'number'];
export const ENVIRONMENTS = ['development', 'staging', 'production'];
export const SETTING_KEY_REGEX = /^[a-z][a-z0-9_]{0,63}$/;

export function isValueValidForType(value, type) {
  if (type === 'boolean') return typeof value === 'boolean';
  if (type === 'string') return typeof value === 'string';
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return false;
}

const valuesSchema = new mongoose.Schema(
  {
    development: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    staging: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    production: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { _id: false },
);

const settingSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      immutable: true,
    },
    key: {
      type: String,
      required: true,
      match: SETTING_KEY_REGEX,
      immutable: true,
    },
    kind: {
      type: String,
      required: true,
      enum: SETTING_KINDS,
      immutable: true,
    },
    type: {
      type: String,
      required: true,
      enum: SETTING_TYPES,
      immutable: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    values: {
      type: valuesSchema,
      required: true,
    },
  },
  {
    collection: 'settings',
    timestamps: true,
  },
);

settingSchema.pre('validate', function validateSettingValues() {
  if (this.kind === 'feature_flag' && this.type !== 'boolean') {
    this.invalidate('type', 'Feature flags must use boolean type');
  }

  for (const env of ENVIRONMENTS) {
    const val = this.values?.[env];
    if (!isValueValidForType(val, this.type)) {
      this.invalidate(`values.${env}`, `Value for ${env} must be a valid ${this.type}`);
    }
  }
});

settingSchema.index({ projectId: 1, key: 1 }, { unique: true });

const Setting = mongoose.model('Setting', settingSchema);

export default Setting;
