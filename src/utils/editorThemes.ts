/**
 * @file CodeMirror 6 theme definitions mapped to user-selectable editor themes.
 */

import { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { oneDark } from '@codemirror/theme-one-dark';

export interface EditorThemeOption {
  value: string;
  label: string;
  isDark: boolean;
}

export const EDITOR_THEMES: EditorThemeOption[] = [
  { value: 'github-light', label: 'GitHub Light', isDark: false },
  { value: 'one-dark', label: 'One Dark', isDark: true },
  { value: 'dracula', label: 'Dracula', isDark: true },
  { value: 'monokai', label: 'Monokai', isDark: true },
  { value: 'solarized-light', label: 'Solarized Light', isDark: false },
  { value: 'solarized-dark', label: 'Solarized Dark', isDark: true },
];

const githubLightTheme: Extension = [
  EditorView.theme(
    {
      '&': { backgroundColor: '#ffffff', color: '#24292f' },
      '.cm-content': { caretColor: '#0969da' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#0969da' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#ddf4ff',
      },
      '.cm-gutters': {
        backgroundColor: '#f6f8fa',
        color: '#6e7781',
        borderRight: '1px solid #d0d7de',
      },
      '.cm-activeLine': { backgroundColor: '#f6f8fa' },
      '.cm-activeLineGutter': { backgroundColor: '#eaeef2' },
    },
    { dark: false }
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: t.keyword, color: '#cf222e', fontWeight: '600' },
      { tag: [t.name, t.deleted, t.character, t.macroName], color: '#24292f' },
      { tag: [t.function(t.variableName), t.labelName], color: '#8250df' },
      { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: '#0550ae' },
      { tag: [t.definition(t.name), t.separator], color: '#24292f' },
      { tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace], color: '#953800' },
      { tag: [t.operator, t.operatorKeyword, t.url, t.escape, t.regexp, t.link], color: '#0550ae' },
      { tag: [t.meta, t.comment], color: '#6e7781', fontStyle: 'italic' },
      { tag: t.string, color: '#0a3069' },
    ])
  ),
];

const draculaTheme: Extension = [
  EditorView.theme(
    {
      '&': { backgroundColor: '#282a36', color: '#f8f8f2' },
      '.cm-content': { caretColor: '#f8f8f0' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#f8f8f0' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#44475a',
      },
      '.cm-gutters': {
        backgroundColor: '#282a36',
        color: '#6272a4',
        borderRight: '1px solid #44475a',
      },
      '.cm-activeLine': { backgroundColor: '#44475a66' },
      '.cm-activeLineGutter': { backgroundColor: '#44475a' },
    },
    { dark: true }
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: t.keyword, color: '#ff79c6', fontWeight: '600' },
      { tag: [t.name, t.deleted, t.character, t.macroName], color: '#f8f8f2' },
      { tag: [t.function(t.variableName), t.labelName], color: '#50fa7b' },
      { tag: [t.typeName, t.className, t.namespace], color: '#8be9fd', fontStyle: 'italic' },
      { tag: [t.number, t.bool, t.atom], color: '#bd93f9' },
      { tag: [t.operator, t.operatorKeyword], color: '#ff79c6' },
      { tag: [t.meta, t.comment], color: '#6272a4', fontStyle: 'italic' },
      { tag: t.string, color: '#f1fa8c' },
    ])
  ),
];

const monokaiTheme: Extension = [
  EditorView.theme(
    {
      '&': { backgroundColor: '#272822', color: '#f8f8f2' },
      '.cm-content': { caretColor: '#f8f8f0' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#f8f8f0' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#49483e',
      },
      '.cm-gutters': {
        backgroundColor: '#272822',
        color: '#75715e',
        borderRight: '1px solid #3e3d32',
      },
      '.cm-activeLine': { backgroundColor: '#3e3d3266' },
      '.cm-activeLineGutter': { backgroundColor: '#3e3d32' },
    },
    { dark: true }
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: t.keyword, color: '#f92672', fontWeight: '600' },
      { tag: [t.function(t.variableName), t.labelName], color: '#a6e22e' },
      { tag: [t.typeName, t.className, t.namespace], color: '#66d9ef', fontStyle: 'italic' },
      { tag: [t.number, t.bool, t.atom], color: '#ae81ff' },
      { tag: [t.operator, t.operatorKeyword], color: '#f92672' },
      { tag: [t.meta, t.comment], color: '#75715e', fontStyle: 'italic' },
      { tag: t.string, color: '#e6db74' },
    ])
  ),
];

const solarizedLightTheme: Extension = [
  EditorView.theme(
    {
      '&': { backgroundColor: '#fdf6e3', color: '#657b83' },
      '.cm-content': { caretColor: '#657b83' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#657b83' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#eee8d5',
      },
      '.cm-gutters': {
        backgroundColor: '#eee8d5',
        color: '#93a1a1',
        borderRight: '1px solid #ddd6c1',
      },
      '.cm-activeLine': { backgroundColor: '#eee8d580' },
      '.cm-activeLineGutter': { backgroundColor: '#eee8d5' },
    },
    { dark: false }
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: t.keyword, color: '#859900', fontWeight: '600' },
      { tag: [t.function(t.variableName), t.labelName], color: '#268bd2' },
      { tag: [t.typeName, t.className, t.namespace], color: '#b58900' },
      { tag: [t.number, t.bool, t.atom], color: '#2aa198' },
      { tag: [t.meta, t.comment], color: '#93a1a1', fontStyle: 'italic' },
      { tag: t.string, color: '#2aa198' },
    ])
  ),
];

const solarizedDarkTheme: Extension = [
  EditorView.theme(
    {
      '&': { backgroundColor: '#002b36', color: '#839496' },
      '.cm-content': { caretColor: '#93a1a1' },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#93a1a1' },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: '#073642',
      },
      '.cm-gutters': {
        backgroundColor: '#073642',
        color: '#586e75',
        borderRight: '1px solid #094655',
      },
      '.cm-activeLine': { backgroundColor: '#07364280' },
      '.cm-activeLineGutter': { backgroundColor: '#073642' },
    },
    { dark: true }
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: t.keyword, color: '#859900', fontWeight: '600' },
      { tag: [t.function(t.variableName), t.labelName], color: '#268bd2' },
      { tag: [t.typeName, t.className, t.namespace], color: '#b58900' },
      { tag: [t.number, t.bool, t.atom], color: '#2aa198' },
      { tag: [t.meta, t.comment], color: '#586e75', fontStyle: 'italic' },
      { tag: t.string, color: '#2aa198' },
    ])
  ),
];

export function getCodeMirrorTheme(
  aceTheme?: string,
  fallbackResolvedTheme: 'light' | 'dark' = 'light'
): Extension {
  const key = (aceTheme || '').trim().toLowerCase();
  switch (key) {
    case 'github-light':
      return githubLightTheme;
    case 'one-dark':
      return oneDark;
    case 'dracula':
      return draculaTheme;
    case 'monokai':
      return monokaiTheme;
    case 'solarized-light':
      return solarizedLightTheme;
    case 'solarized-dark':
      return solarizedDarkTheme;
    default:
      return fallbackResolvedTheme === 'dark' ? oneDark : githubLightTheme;
  }
}
