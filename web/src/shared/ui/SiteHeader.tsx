"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { reloadAt, useAccountActions } from "../../hooks/use-account-actions";
import { selectCartCount, useCartStore } from "../../store/cart-store";
import { useAccount, type HeaderAccount } from "./AccountContext";
import { CartIcon, MenuIcon, SearchIcon } from "./Icons";

export function SiteHeader({ account: given }: { account?: HeaderAccount }) {
  const fromServer = useAccount();
  const account = given === undefined ? fromServer : given;
  const count = useCartStore(selectCartCount);
  const role = useCartStore((state) => state.role);
  const setRole = useCartStore((state) => state.setRole);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const actions = useAccountActions();
  const accountRole = account === undefined ? undefined : (account?.role ?? null);

  // The cart is read from local storage after the first render, and invalid data is dropped there (NF-ZT-08).
  useEffect(() => {
    void useCartStore.persist.rehydrate();
  }, []);

  // The server is the source of the role. The store only lets other components read it (F-WEB-09).
  useEffect(() => {
    if (accountRole !== undefined) setRole(accountRole);
  }, [accountRole, setRole]);

  async function signOut(): Promise<void> {
    setRole(null);
    const result = await actions.signOut();
    if (result.ok) reloadAt("/");
  }

  function closeOnEscape(event: KeyboardEvent<HTMLElement>): void {
    if (event.key === "Escape" && menuOpen) {
      setMenuOpen(false);
      menuButton.current?.focus();
    }
  }

  return (
    <header className="site-header">
      <div className="header-row page-width">
        <Link href="/" className="logo">
          Marketplace Trust
        </Link>
        <form role="search" action="/search" method="get" className="header-search">
          <label htmlFor="header-search-input" className="visually-hidden">
            Search the shop
          </label>
          <input id="header-search-input" name="q" type="search" autoComplete="off" placeholder="Search the shop" />
          <button type="submit" className="button button-primary">
            <SearchIcon />
            <span>Search</span>
          </button>
        </form>
        <nav aria-label="Main" className="header-nav" onKeyDown={closeOnEscape}>
          <Link href="/cart" className="cart-link">
            <CartIcon />
            <span>{`Cart, ${count} ${count === 1 ? "item" : "items"}`}</span>
          </Link>
          <button
            type="button"
            ref={menuButton}
            className="button button-secondary menu-button"
            aria-expanded={menuOpen}
            aria-controls="account-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MenuIcon />
            <span>Menu</span>
          </button>
          <ul id="account-menu" className={menuOpen ? "account-menu is-open" : "account-menu"}>
            {role === null ? (
              <li>
                <Link href="/sign-in" className="menu-link">
                  Sign in
                </Link>
              </li>
            ) : (
              <>
                <li>
                  <span className="menu-text">{`Signed in as ${account?.displayName ?? role}`}</span>
                </li>
                {role === "buyer" ? (
                  <li>
                    <Link href="/become-seller" className="menu-link">
                      Become a seller
                    </Link>
                  </li>
                ) : null}
                <li>
                  <button type="button" className="button button-secondary" onClick={() => void signOut()}>
                    Sign out
                  </button>
                </li>
              </>
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
