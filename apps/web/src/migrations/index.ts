import * as migration_20261030_225034_initial from './20261030_225034_initial';
import * as migration_20261102_183541_add_note_slug from './20261102_183541_add_note_slug';
import * as migration_20261102_215906_remove_legacy_code_block from './20261102_215906_remove_legacy_code_block';
import * as migration_20261105_154605_payload_beta_7 from './20261105_154605_payload_beta_7';
import * as migration_20261105_160042_relabel_clamped_password_hashes from './20261105_160042_relabel_clamped_password_hashes';
import * as migration_20261105_190440_add_user_role from './20261105_190440_add_user_role';
import * as migration_20261106_212540_add_note_cover_icon from './20261106_212540_add_note_cover_icon';
import * as migration_20261111_094442_add_user_api_key from './20261111_094442_add_user_api_key';
import * as migration_20261111_181656_payload_beta_8 from './20261111_181656_payload_beta_8';
import * as migration_20261206_191933_payload_beta_12 from './20261206_191933_payload_beta_12';
import * as migration_20261206_194622_note_ui_field from './20261206_194622_note_ui_field';
import * as migration_20261209_195117_note_owner_secret from './20261209_195117_note_owner_secret';
import * as migration_20261209_205738_note_title_content from './20261209_205738_note_title_content';
import * as migration_20261210_055013_google_sign_in from './20261210_055013_google_sign_in';
import * as migration_20261223_034300_note_visibility from './20261223_034300_note_visibility';
import * as migration_20261226_043254_short_note_ids from './20261226_043254_short_note_ids';
import * as migration_20261227_113016_note_shared_access from './20261227_113016_note_shared_access';
import * as migration_20261228_060345_remove_note_slug_cover_icon from './20261228_060345_remove_note_slug_cover_icon';
import * as migration_20261228_062000_no_public_notes from './20261228_062000_no_public_notes';
import * as migration_20261228_101536_remove_folders_tags from './20261228_101536_remove_folders_tags';

export const migrations = [
  {
    up: migration_20261030_225034_initial.up,
    down: migration_20261030_225034_initial.down,
    name: '20261030_225034_initial',
  },
  {
    up: migration_20261102_183541_add_note_slug.up,
    down: migration_20261102_183541_add_note_slug.down,
    name: '20261102_183541_add_note_slug',
  },
  {
    up: migration_20261102_215906_remove_legacy_code_block.up,
    down: migration_20261102_215906_remove_legacy_code_block.down,
    name: '20261102_215906_remove_legacy_code_block',
  },
  {
    up: migration_20261105_154605_payload_beta_7.up,
    down: migration_20261105_154605_payload_beta_7.down,
    name: '20261105_154605_payload_beta_7',
  },
  {
    up: migration_20261105_160042_relabel_clamped_password_hashes.up,
    down: migration_20261105_160042_relabel_clamped_password_hashes.down,
    name: '20261105_160042_relabel_clamped_password_hashes',
  },
  {
    up: migration_20261105_190440_add_user_role.up,
    down: migration_20261105_190440_add_user_role.down,
    name: '20261105_190440_add_user_role',
  },
  {
    up: migration_20261106_212540_add_note_cover_icon.up,
    down: migration_20261106_212540_add_note_cover_icon.down,
    name: '20261106_212540_add_note_cover_icon',
  },
  {
    up: migration_20261111_094442_add_user_api_key.up,
    down: migration_20261111_094442_add_user_api_key.down,
    name: '20261111_094442_add_user_api_key',
  },
  {
    up: migration_20261111_181656_payload_beta_8.up,
    down: migration_20261111_181656_payload_beta_8.down,
    name: '20261111_181656_payload_beta_8',
  },
  {
    up: migration_20261206_191933_payload_beta_12.up,
    down: migration_20261206_191933_payload_beta_12.down,
    name: '20261206_191933_payload_beta_12',
  },
  {
    up: migration_20261206_194622_note_ui_field.up,
    down: migration_20261206_194622_note_ui_field.down,
    name: '20261206_194622_note_ui_field',
  },
  {
    up: migration_20261209_195117_note_owner_secret.up,
    down: migration_20261209_195117_note_owner_secret.down,
    name: '20261209_195117_note_owner_secret',
  },
  {
    up: migration_20261209_205738_note_title_content.up,
    down: migration_20261209_205738_note_title_content.down,
    name: '20261209_205738_note_title_content',
  },
  {
    up: migration_20261210_055013_google_sign_in.up,
    down: migration_20261210_055013_google_sign_in.down,
    name: '20261210_055013_google_sign_in',
  },
  {
    up: migration_20261223_034300_note_visibility.up,
    down: migration_20261223_034300_note_visibility.down,
    name: '20261223_034300_note_visibility',
  },
  {
    up: migration_20261226_043254_short_note_ids.up,
    down: migration_20261226_043254_short_note_ids.down,
    name: '20261226_043254_short_note_ids',
  },
  {
    up: migration_20261227_113016_note_shared_access.up,
    down: migration_20261227_113016_note_shared_access.down,
    name: '20261227_113016_note_shared_access',
  },
  {
    up: migration_20261228_060345_remove_note_slug_cover_icon.up,
    down: migration_20261228_060345_remove_note_slug_cover_icon.down,
    name: '20261228_060345_remove_note_slug_cover_icon',
  },
  {
    up: migration_20261228_062000_no_public_notes.up,
    down: migration_20261228_062000_no_public_notes.down,
    name: '20261228_062000_no_public_notes',
  },
  {
    up: migration_20261228_101536_remove_folders_tags.up,
    down: migration_20261228_101536_remove_folders_tags.down,
    name: '20261228_101536_remove_folders_tags'
  },
];
