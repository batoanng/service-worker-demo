import config from '@batoanng/eslint-config';
import next from '@batoanng/eslint-config/next';
import test from '@batoanng/eslint-config/test';
import typed from '@batoanng/eslint-config/typed';

export default [{ ignores: ['next-env.d.ts'] }, ...config, ...typed, ...next, ...test];
