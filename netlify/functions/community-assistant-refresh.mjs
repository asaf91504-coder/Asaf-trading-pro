import {COMMUNITY_AVAILABLE,communityUnavailable} from '../../server/community-availability.mjs';
import {refreshCommunityAssistants} from '../../server/community-assistants.mjs';
// Native scheduled invocations only; reads the existing headline cache and
// creates at most one opening every two hours, without model/provider calls.
export default async function handler(){
 if(!COMMUNITY_AVAILABLE)return communityUnavailable();
 try{return Response.json(await refreshCommunityAssistants())}
 catch{return Response.json({status:'unavailable'},{status:503})}
}
