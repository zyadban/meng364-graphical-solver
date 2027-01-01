import { render } from 'preact';
import 'katex/dist/katex.min.css';
import './style.css';
import { App } from './app';
render(<App />, document.getElementById('app')!);
