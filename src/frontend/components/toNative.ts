/**
 * UI Kit sends a native component's props to Jira as data, so an element inside a prop
 * (a table cell, say) must already be made of native components. This resolves our own
 * components into the native elements they return. They must not use hooks.
 */
import { Children, cloneElement, Fragment, isValidElement } from 'react';
import type { FunctionComponent, ReactElement, ReactNode } from 'react';

type WithChildren = { children?: ReactNode };

const childrenOf = (element: ReactElement<WithChildren>): ReactNode[] =>
  Children.toArray(element.props.children).map(toNative);

export function toNative(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(toNative);
  if (!isValidElement<WithChildren>(node)) return node;
  if (node.type === Fragment) return childrenOf(node);
  if (typeof node.type === 'function') {
    return toNative((node.type as FunctionComponent<WithChildren>)(node.props));
  }
  return node.props.children === undefined
    ? node
    : cloneElement(node, undefined, ...childrenOf(node));
}
