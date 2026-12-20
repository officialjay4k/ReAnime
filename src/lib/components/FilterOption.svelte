<script lang="ts">
	let {
		label,
		name,
		checked = false,
		type = 'checkbox',
		onchange
	}: {
		label: string;
		name: string;
		checked?: boolean;
		type?: 'checkbox' | 'radio';
		onchange: () => void;
	} = $props();
</script>

<li class="c-1lw77zl">
	<label class="c-1lw77zl group flex cursor-pointer items-center space-x-3">
		<input
			{type}
			{name}
			{checked}
			{onchange}
			class="custom-radio c-1lw77zl h-4 w-4 cursor-pointer border-zinc-700 bg-zinc-800 text-primary"
		/>
		<span
			class="c-1lw77zl text-sm font-medium text-gray-300 transition-colors duration-150 group-hover:text-white"
			>{label}</span
		>
	</label>
</li>
