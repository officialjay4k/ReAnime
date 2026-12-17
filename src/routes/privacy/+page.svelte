<script lang="ts">
	import LegalPage from '$lib/components/LegalPage.svelte';
</script>

<LegalPage title="Privacy Policy" updated="May 2026">
	<p>This policy explains what CloudHub stores when you use the site, why we store it, and how you can get rid of it.</p>

	<h2>What we collect</h2>
	<ul>
		<li><strong>Account data</strong> — email, username, hashed password, avatar and profile settings you enter.</li>
		<li><strong>Usage data</strong> — watch history, progress, watchlist, comments, likes, friend list and messages.</li>
		<li><strong>Technical data</strong> — a session cookie, IP address and user agent for security and rate limiting.</li>
	</ul>

	<h2>Cookies</h2>
	<p>We set one HttpOnly session cookie when you sign in. It holds a signed session identifier and nothing else. Analytics are aggregate and set no cookies.</p>

	<h2>Third parties</h2>
	<p>Catalog metadata comes from public anime databases. Video is delivered by third-party hosts, and those hosts see your IP address when the player requests a stream. We do not sell personal data.</p>

	<h2>Your rights</h2>
	<p>You can export or delete your account from preferences. Deleting removes your profile, comments and history. Backups rotate out within 30 days.</p>

	<h2>Contact</h2>
	<p>Privacy questions go through <a class="text-primary hover:underline" href="/contact">contact</a>.</p>
</LegalPage>
